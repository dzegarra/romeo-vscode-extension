// The search of a board page (042/FR-002, FR-003, FR-005), shared by the Release planner, the Capacity planner
// and the Sprint timeline. `useFind` holds what is asked for; the page works out what matches from `state` and
// gives the result to `useFindWalk`, which holds the current match.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { NO_FIND, type FindBadge, type FindState } from "../../core/find/query.ts";
import { keepCurrent, stepMatch } from "../../core/find/walk.ts";

/** After the last key, so the board is not worked out at every letter (ms). */
export const SETTLE_MS = 200;

export interface UseFindOptions {
  /** What the page had saved (`vscode.setState`), read once. */
  saved: FindState | undefined;
  /**
   * Saves the search. The page writes it under its own key of the state it already keeps (`useVsCodeState`), so
   * neither write loses the other's keys.
   */
  onSave: (find: FindState) => void;
  /** Esc outside the box, along with ending the chain (the Release planner lets its picks go). */
  onEscape?: () => void;
}

export interface Find {
  /** The text of the box. */
  typed: string;
  /** What the board follows: `text` is the typed one once it has settled. */
  state: FindState;
  /** Given to the box's input: Ctrl/Cmd + F focuses it. Without an input on the page the key is left alone. */
  inputRef: RefObject<HTMLInputElement | null>;
  setText: (text: string) => void;
  toggleBadge: (badge: FindBadge) => void;
  /** Starts a chain or asks for one item; undefined ends it. */
  setFocus: (focus: FindState["focus"]) => void;
  /** The box's clear button: the text and the chain; the ticked badges stay. */
  clear: () => void;
  /** Esc in the box: clears the text; with none, ends the chain. */
  escape: () => void;
}

const isMac = (): boolean => /Mac|iPhone|iPad/.test(navigator.platform);

/** Elements that take Esc for themselves. */
const OWN_ESCAPE =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

export function useFind({ saved, onSave, onEscape }: UseFindOptions): Find {
  const [initial] = useState<FindState>(() => ({ ...NO_FIND, ...saved }));
  const [typed, setTyped] = useState(initial.text);
  const [text, setSettled] = useState(initial.text);
  const [badges, setBadges] = useState<FindBadge[]>(initial.badges);
  const [focus, setFocus] = useState(initial.focus);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!typed) return undefined;
    const timer = window.setTimeout(() => setSettled(typed), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const setText = useCallback((next: string): void => {
    setTyped(next);
    // Cleared at once: nothing to wait for.
    if (!next) setSettled("");
  }, []);
  const toggleBadge = useCallback((badge: FindBadge): void => {
    setBadges((old) => (old.includes(badge) ? old.filter((b) => b !== badge) : [...old, badge]));
  }, []);
  const clear = useCallback((): void => {
    setText("");
    setFocus(undefined);
  }, [setText]);
  const escape = useCallback((): void => {
    if (typed) setText("");
    else setFocus(undefined);
  }, [typed, setText]);

  const save = useRef(onSave);
  const outside = useRef(onEscape);
  useEffect(() => {
    save.current = onSave;
    outside.current = onEscape;
  });
  useEffect(() => {
    save.current({ text: typed, badges, ...(focus ? { focus } : {}) });
  }, [typed, badges, focus]);

  // On the window, after the popovers' own listeners on the document: one that closes on Esc stops it there.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        if (event.target instanceof Element && event.target.closest(OWN_ESCAPE)) return;
        setFocus(undefined);
        outside.current?.();
        return;
      }
      const mac = isMac();
      if (
        event.key.toLowerCase() === "f" &&
        (mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        inputRef.current
      ) {
        event.preventDefault();
        inputRef.current.focus();
        inputRef.current.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const state = useMemo<FindState>(
    () => ({ text, badges, ...(focus ? { focus } : {}) }),
    [text, badges, focus],
  );
  return useMemo(
    () => ({ typed, state, inputRef, setText, toggleBadge, setFocus, clear, escape }),
    [typed, state, setText, toggleBadge, clear, escape],
  );
}

export interface UseFindWalkOptions<T extends { token: string }> {
  /** What matches, drawn or about to be: the current match is kept while it is one of them. */
  hits: ReadonlySet<string>;
  /** The matches the board draws, in walk order. */
  targets: readonly T[];
  /**
   * Scrolls to the match when it is not entirely in view, and flashes it. Called after the render that has the
   * target, so after the layout that opened what hid it.
   */
  reveal: (target: T) => void;
  /** The match a new chain or item starts on; `reveal`: it is brought into view too. */
  start?: { token: string; reveal: boolean } | undefined;
}

export interface FindWalk<T> {
  current: T | undefined;
  /** The current match's place from 1; 0 while there is none. */
  position: number;
  next: () => void;
  previous: () => void;
}

export function useFindWalk<T extends { token: string }>({
  hits,
  targets,
  reveal,
  start,
}: UseFindWalkOptions<T>): FindWalk<T> {
  const [walk, setWalk] = useState<{
    token: string | undefined;
    started: string | undefined;
    step: number;
  }>({ token: undefined, started: undefined, step: 0 });
  // State adjusted while rendering: a new start, or a current match that no longer matches.
  const wanted = start?.token;
  if (wanted !== walk.started && (wanted === undefined || hits.has(wanted))) {
    setWalk({
      token: wanted ?? keepCurrent(walk.token, hits),
      started: wanted,
      step: wanted !== undefined && start?.reveal ? walk.step + 1 : walk.step,
    });
  } else if (walk.token !== keepCurrent(walk.token, hits)) {
    setWalk({ ...walk, token: undefined });
  }
  const index = targets.findIndex((target) => target.token === walk.token);
  const current = index < 0 ? undefined : targets[index];

  // Once per step, as soon as the target is drawn: a match that only moves later is left where it is.
  const revealed = useRef(0);
  useEffect(() => {
    if (!current || revealed.current === walk.step) return;
    revealed.current = walk.step;
    reveal(current);
  }, [walk.step, current, reveal]);

  const move = useCallback(
    (by: 1 | -1): void => {
      const token = stepMatch(
        targets.map((target) => target.token),
        current?.token,
        by,
      );
      if (token !== undefined) setWalk((old) => ({ ...old, token, step: old.step + 1 }));
    },
    [targets, current],
  );
  const next = useCallback(() => move(1), [move]);
  const previous = useCallback(() => move(-1), [move]);
  return useMemo(
    () => ({ current, position: index + 1, next, previous }),
    [current, index, next, previous],
  );
}
