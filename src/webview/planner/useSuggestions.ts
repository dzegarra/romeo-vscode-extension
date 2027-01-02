// What the Release planner's page keeps about its Suggestions (043/FR-011 to FR-014): the sidebar, the chip and the
// pin filter, the card picked with its option, the host's answer for it, the write and the applied cards. The list
// itself is the host's. `suggestionReducer` is pure; the hook adds what is posted.
import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import type { SuggestionKind, SuggestionList } from "../../core/planner/suggestions/types.ts";
import type { AppliedSuggestion } from "../components/SuggestionsPanel/SuggestionsPanel.tsx";
import type { PlanSnapshot, PlannerHostMessage, PlannerMessage } from "../plannerProtocol.ts";

type PlanAnswer = Extract<PlannerHostMessage, { type: "suggestionPlan" }>;

/** The card picked; `seq` tells its answers from those of an earlier pick. */
export interface Picked {
  key: string;
  option: number;
  seq: number;
}

export interface SuggestionState {
  /** What the host last sent; none before the first list. */
  list?: SuggestionList;
  open: boolean;
  kind?: SuggestionKind | undefined;
  /** The keys of a pin's light bulb: only those are listed. */
  only?: readonly string[] | undefined;
  selected?: Picked | undefined;
  /** The writes and the preview of the picked option; none yet: being read. */
  answer?: PlanAnswer | undefined;
  /** The apply sent and not yet answered; `running` off: the plan locked and nothing is being written. */
  applying?:
    | (Picked & { suggestion: AppliedSuggestion["suggestion"]; running: boolean })
    | undefined;
  applied: readonly AppliedSuggestion[];
}

export type SuggestionAction =
  | { type: "open"; open: boolean }
  | { type: "kind"; kind?: SuggestionKind | undefined }
  | { type: "only"; keys?: readonly string[] | undefined }
  | { type: "ask"; picked: Picked }
  | { type: "endPreview" }
  /** The plan changed under a running write: its preview goes, its lines stay. */
  | { type: "dropPreview" }
  | { type: "applying" }
  | { type: "stopApplying" }
  /** A plan load started. */
  | { type: "load" }
  | { type: "list"; list: SuggestionList }
  | { type: "answer"; answer: PlanAnswer }
  | { type: "applied"; key: string; at: number };

export const initialSuggestions = (open: boolean): SuggestionState => ({ open, applied: [] });

const NOTHING_PICKED = { selected: undefined, answer: undefined } as const;

const same = (a: Picked | undefined, b: Omit<Picked, "seq"> & { seq: number }): boolean =>
  a?.key === b.key && a.option === b.option && a.seq === b.seq;

/** The picked card is still in the list, with its option. */
const listed = (list: SuggestionList | undefined, picked: Picked): boolean => {
  const found = list?.items.find((item) => item.key === picked.key);
  return !!found && picked.option < Math.max(1, found.options.length);
};

export function suggestionReducer(
  state: SuggestionState,
  action: SuggestionAction,
): SuggestionState {
  switch (action.type) {
    case "open":
      if (action.open) return { ...state, open: true };
      return { ...initialSuggestions(false), ...(state.list ? { list: state.list } : {}) };
    case "kind":
      return { ...state, kind: action.kind, only: undefined };
    case "only":
      return { ...state, only: action.keys, kind: undefined };
    case "ask":
      return { ...state, selected: action.picked, answer: undefined };
    case "endPreview":
      return state.selected ? { ...state, ...NOTHING_PICKED } : state;
    case "dropPreview": {
      if (!state.answer?.preview) return state;
      const { preview: _preview, ...answer } = state.answer;
      return { ...state, answer };
    }
    case "applying": {
      const { selected, list } = state;
      const suggestion = list?.items.find((item) => item.key === selected?.key);
      if (!selected || !suggestion) return state;
      return { ...state, applying: { ...selected, suggestion, running: true } };
    }
    case "stopApplying":
      return state.applying?.running
        ? { ...state, applying: { ...state.applying, running: false } }
        : state;
    case "load":
      return state.applied.length ? { ...state, applied: [] } : state;
    case "list": {
      const { list } = action;
      const keys = new Set(list.items.map((item) => item.key));
      const only = state.only?.filter((key) => keys.has(key));
      const next = { ...state, list, only: only?.length ? only : undefined };
      // A running write may have taken its own card out of the list already: its answer is still to come.
      return state.selected && !state.applying?.running && !listed(list, state.selected)
        ? { ...next, ...NOTHING_PICKED }
        : next;
    }
    case "answer": {
      const { answer } = action;
      const ofApply =
        same(state.applying, answer) && (!!answer.changed || answer.refusal !== undefined);
      const next = ofApply ? { ...state, applying: undefined } : state;
      if (!same(state.selected, answer)) return next;
      return listed(state.list, answer) ? { ...next, answer } : { ...next, ...NOTHING_PICKED };
    }
    case "applied": {
      const { applying } = state;
      if (applying?.key !== action.key) return state;
      const { suggestion, option } = applying;
      return {
        ...state,
        ...(state.selected?.key === action.key ? NOTHING_PICKED : {}),
        applying: undefined,
        applied: [{ suggestion, option, at: action.at }, ...state.applied],
      };
    }
  }
}

export interface Suggestions extends SuggestionState {
  /** Feed it every host message; `writing`: a write is under way. */
  onHost: (message: PlannerHostMessage, writing: boolean) => void;
  setOpen: (open: boolean) => void;
  setKind: (kind?: SuggestionKind) => void;
  setOnly: (keys?: readonly string[]) => void;
  /** Picks a card's option and asks the host for it; the same one again closes it. False: nothing was picked. */
  select: (key: string, option: number) => boolean;
  endPreview: () => void;
  apply: () => void;
}

export function useSuggestions({
  plan,
  initialOpen,
  onOpenChange,
  post,
}: {
  /** The plan on screen, as it is: a new one drops the preview. */
  plan: PlanSnapshot | undefined;
  /** The sidebar was open when the page was hidden. */
  initialOpen: boolean;
  onOpenChange: (open: boolean) => void;
  post: (message: PlannerMessage) => void;
}): Suggestions {
  const [state, dispatch] = useReducer(suggestionReducer, initialOpen, initialSuggestions);
  const latest = useRef(state);
  latest.current = state;
  const seq = useRef(0);

  // The host reads the capacity only while the sidebar is open (FR-017). It forgets when the panel hides, so a page
  // that comes back open says it again.
  const told = useRef(false);
  useEffect(() => {
    if (told.current === state.open) return;
    told.current = state.open;
    onOpenChange(state.open);
    post({ type: "suggestionsOpen", visible: state.open });
  }, [state.open, onOpenChange, post]);

  const ask = useCallback(
    (key: string, option: number): void => {
      seq.current += 1;
      const picked = { key, option, seq: seq.current };
      dispatch({ type: "ask", picked });
      const found = latest.current.list?.items.find((item) => item.key === key);
      // A card with no way to fix it opens, and there is nothing to ask.
      if (found?.options[option]) post({ type: "selectSuggestion", ...picked });
    },
    [post],
  );

  // A new plan: the preview was of the old one, so the picked option is asked again.
  const asked = useRef(plan);
  useEffect(() => {
    if (asked.current === plan) return;
    asked.current = plan;
    const { selected, applying } = latest.current;
    if (!selected) return;
    if (applying?.running) dispatch({ type: "dropPreview" });
    else ask(selected.key, selected.option);
  }, [plan, ask]);

  const onHost = useCallback((m: PlannerHostMessage, writing: boolean): void => {
    if (m.type === "suggestions") {
      const { type: _type, ...list } = m;
      dispatch({ type: "list", list });
    } else if (m.type === "suggestionPlan") dispatch({ type: "answer", answer: m });
    else if (m.type === "suggestionApplied") dispatch({ type: "applied", key: m.key, at: m.at });
    else if (m.type === "loading" && m.loading) dispatch({ type: "load" });
    // An apply the host turns down for the lock is answered with this alone.
    else if (m.type === "lockState" && m.locked && !writing) dispatch({ type: "stopApplying" });
  }, []);

  const setOpen = useCallback((open: boolean) => dispatch({ type: "open", open }), []);
  const setKind = useCallback((kind?: SuggestionKind) => dispatch({ type: "kind", kind }), []);
  const setOnly = useCallback((keys?: readonly string[]) => dispatch({ type: "only", keys }), []);
  const endPreview = useCallback(() => dispatch({ type: "endPreview" }), []);
  const select = useCallback(
    (key: string, option: number): boolean => {
      const { selected, applying } = latest.current;
      if (applying?.running) return false;
      if (selected?.key === key && selected.option === option) {
        dispatch({ type: "endPreview" });
        return false;
      }
      ask(key, option);
      return true;
    },
    [ask],
  );
  const apply = useCallback((): void => {
    const { selected, answer, applying } = latest.current;
    if (!selected || answer?.signature === undefined || applying?.running) return;
    dispatch({ type: "applying" });
    const { key, option } = selected;
    post({ type: "applySuggestion", key, option, signature: answer.signature });
  }, [post]);

  // Esc from anywhere that does not use it itself; the sidebar has its own.
  useEffect(() => {
    if (!state.open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target instanceof Element ? event.target : undefined;
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !target?.closest('input, textarea, [role="dialog"], [role="menu"]')
      )
        setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.open, setOpen]);

  return useMemo(
    () => ({ ...state, onHost, setOpen, setKind, setOnly, select, endPreview, apply }),
    [state, onHost, setOpen, setKind, setOnly, select, endPreview, apply],
  );
}
