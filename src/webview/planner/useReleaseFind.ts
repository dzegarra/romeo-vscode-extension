// Find, the filters and the chain on the Release planner (042/FR-001 to FR-012, 062/FR-011 to FR-015): what matches,
// what the board lights, the folds the search adds and the walk. Typed text and a chain open what hides their matches;
// filters alone open only the match walked to. The added layer (lanes and finished groups) is never saved nor sent to
// the host; the Epics and Features opened are written into the page's own folds, and stay open.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { appliedFilters, isFiltering, type TypesWith } from "../../core/find/filters.ts";
import type { FindState } from "../../core/find/query.ts";
import {
  findMatches,
  findTargets,
  keepParents,
  mergeFolds,
  opensOf,
  type FindBoard,
  type FindFolds,
  type FindOpen,
  type FindResult,
} from "../../core/planner/find.ts";
import { stepMatch, type FindTarget } from "../../core/find/walk.ts";
import type { SearchResult } from "../components/SearchField/SearchMatches.tsx";
import type { TeamsBoardFind } from "../components/TeamsBoard/TeamsBoard.tsx";
import { useFind, useFindWalk, type Find } from "../find/useFind.ts";
import { chainOf } from "../../core/planner/chain.ts";
import type { PlanItem, PlanSnapshot, PlanType } from "../plannerProtocol.ts";
import type { Board, BoardModel } from "./board.ts";

/** The search's part of the page's saved state (042/FR-005). */
export interface FindSaved {
  find?: FindState;
  /** The current match, so it stays one after a reload of the page. */
  findCurrent?: string | undefined;
  /** The release the chain was started in: another release drops it. */
  focusRelease?: string | undefined;
}

type Set_<T> = Dispatch<SetStateAction<ReadonlySet<T>>>;

interface Options {
  model: BoardModel | undefined;
  /** The plan's items: the lanes' own carry no assignee. */
  items: readonly PlanItem[] | undefined;
  /** The plan's types and which have Effort, for the values and "None" of the filters. */
  types: readonly PlanType[] | undefined;
  typesWith: TypesWith | undefined;
  addedFields: PlanSnapshot["addedFields"];
  releaseKey: string;
  saved: FindSaved;
  onSave: (change: FindSaved) => void;
  /** The page's own folds. */
  folds: FindFolds;
  setOpen: Set_<number>;
  setGroupsOpen: Set_<number>;
  setUnfolded: Set_<string>;
  setFoldedLanes: Set_<string>;
  /** The Esc that ends the chain. */
  onEscape: () => void;
}

const NONE: ReadonlySet<string> = new Set();
const NOTHING: FindOpen = {
  cards: new Set(),
  groups: new Set(),
  lanes: new Set(),
  done: new Set(),
};

/** Changes only when the matches, what hides them or what is done about it do. */
const keyOf = (result: FindResult | undefined, filtering: boolean): string =>
  result
    ? [result.hits, result.open.cards, result.open.groups, result.open.lanes, result.open.done]
        .map((set) => [...set].join())
        .concat(String(filtering), String(result.atOnce))
        .join(";")
    : "";

/** The added layer: lanes to unfold and finished groups; cards and groups go into the page's folds. */
type Layer = Pick<FindOpen, "lanes" | "done">;

const union = (a: Layer, b: Layer): Layer => ({
  lanes: new Set([...a.lanes, ...b.lanes]),
  done: new Set([...a.done, ...b.done]),
});

const without = <T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
  if (!set.has(value)) return set;
  const next = new Set(set);
  next.delete(value);
  return next;
};

export interface ReleaseFind {
  find: Find;
  /** The chain (or the one item) shown; none when it belongs to another release. */
  focus: FindState["focus"];
  /** Shows the chain of a PBI or Bug (`chain`), or one item alone, of the release shown. */
  startFocus: (focus: NonNullable<FindState["focus"]>) => void;
  endFocus: () => void;
  /** Opens what hides a match the walk goes to (062/FR-011). */
  openMatch: (token: string) => void;
  /** Opens what hides an item that a chain line goes to (042/FR-013). */
  openFor: (id: number) => void;
  /** The folds the board is laid out with: the page's and the search's. */
  folds: FindFolds;
  /** The matches, none or more, while the board is searching: the arrows that name none fade. */
  hits: ReadonlySet<string> | undefined;
  /** The board the search looks at: the filters' properties and values come from it. */
  board: FindBoard | undefined;
  /** Folds a lane by hand; one the search opened stays open while the search lasts. */
  foldLane: (team: string) => void;
  /** Folds a finished group by hand, likewise. */
  foldDone: (key: string) => void;
  /** Given at each render: keeps the view still, called before the search changes what is open. */
  holdWith: (hold: () => void) => void;
  /** What the search found; `useReleaseWalk` takes it once the board is laid out. */
  result: FindResult | undefined;
  savedCurrent: string | undefined;
  onSave: (change: FindSaved) => void;
}

export function useReleaseFind({
  model,
  items,
  types,
  typesWith,
  addedFields,
  releaseKey,
  saved,
  onSave,
  folds,
  setOpen,
  setGroupsOpen,
  setUnfolded,
  setFoldedLanes,
  onEscape,
}: Options): ReleaseFind {
  const find = useFind({
    saved: saved.find,
    onSave: useCallback((state: FindState) => onSave({ find: state }), [onSave]),
    onEscape,
  });
  const { setFocus } = find;
  const [focusRelease, setFocusRelease] = useState(saved.focusRelease);
  const stale =
    find.state.focus !== undefined &&
    releaseKey !== "" &&
    focusRelease !== undefined &&
    focusRelease !== releaseKey;
  const state = useMemo<FindState>(
    () => (stale ? { text: find.state.text, filters: find.state.filters } : find.state),
    [stale, find.state],
  );
  useEffect(() => {
    if (stale) setFocus(undefined);
  }, [stale, setFocus]);
  const startFocus = useCallback(
    (focus: NonNullable<FindState["focus"]>): void => {
      setFocusRelease(releaseKey);
      onSave({ focusRelease: releaseKey });
      setFocus(focus);
    },
    [releaseKey, onSave, setFocus],
  );
  const endFocus = useCallback((): void => setFocus(undefined), [setFocus]);
  const findBoard = useMemo<FindBoard | undefined>(
    () =>
      model && items
        ? {
            lanes: model.lanes,
            release: { start: model.start, end: model.end + 1 },
            items: new Map(items.map((item) => [item.id, item])),
            types,
            typesWith,
            addedFields,
          }
        : undefined,
    [model, items, types, typesWith, addedFields],
  );
  const chain = useMemo(
    () => (items && state.focus?.chain ? chainOf(items, state.focus.id) : undefined),
    [items, state.focus],
  );
  const result = useMemo(
    () => (findBoard ? findMatches(findBoard, state, chain) : undefined),
    [findBoard, state, chain],
  );
  const filtering = appliedFilters(state.filters, addedFields).some(isFiltering);
  const key = keyOf(result, filtering);
  // `auto`: what the text or the chain opens now. `kept`: what stays until nothing is searched any more (062/FR-012):
  // what the walk opened, and what was opened while a filter was on, so that removing one closes nothing.
  const [layer, setLayer] = useState({
    key: "",
    release: "",
    auto: NOTHING as Layer,
    kept: NOTHING as Layer,
  });
  const apply = (): void => {
    const open = result?.atOnce ? result.open : NOTHING;
    setLayer((old) => {
      const kept = result && old.release === releaseKey ? old.kept : NOTHING;
      return {
        key,
        release: releaseKey,
        auto: open,
        kept: filtering ? union(kept, open) : kept,
      };
    });
    setOpen((set) => keepParents({ open: set, groupsOpen: set }, open).open);
    setGroupsOpen((set) => keepParents({ open: set, groupsOpen: set }, open).groupsOpen);
  };
  // The first board is laid out with the layer at once: there is no view to keep, and the saved scroll is for it.
  const [drawn, setDrawn] = useState(false);
  if (!drawn && findBoard) {
    setDrawn(true);
    apply();
  }
  const hold = useRef<() => void>(() => undefined);
  const holdWith = (next: () => void): void => {
    hold.current = next;
  };
  // Later changes go through a layout effect: the view is held on the layout still on screen, then the folds change.
  useLayoutEffect(() => {
    if (!drawn || key === layer.key) return;
    if (releaseKey === layer.release) hold.current();
    apply();
  });

  const merged = mergeFolds(folds, { ...NOTHING, ...union(layer.auto, layer.kept) });

  // A lane or a group the page had open is the reader's: it leaves the layer too.
  const leave = (part: keyof Layer, value: string): void =>
    setLayer((old) => ({
      ...old,
      auto: { ...old.auto, [part]: without(old.auto[part], value) },
      kept: { ...old.kept, [part]: without(old.kept[part], value) },
    }));
  const foldLane = (team: string): void => {
    if (folds.foldedLanes.has(team)) return;
    setFoldedLanes((set) => new Set([...set, team]));
    leave("lanes", team);
  };
  const foldDone = (done: string): void => {
    if (!folds.unfolded.has(done)) return;
    setUnfolded((set) => without(set, done));
    leave("done", done);
  };

  // The Epic and Feature open for good; a lane or a finished group joins the search's layer.
  const openParents = (open: FindOpen): void => {
    setOpen((set) => keepParents({ open: set, groupsOpen: set }, open).open);
    setGroupsOpen((set) => keepParents({ open: set, groupsOpen: set }, open).groupsOpen);
  };
  const join = (open: FindOpen): void =>
    setLayer((old) => ({ ...old, kept: union(old.kept, open) }));
  const openMatch = (token: string): void => {
    const place = result?.places.get(token);
    if (!place) return;
    hold.current();
    const open = opensOf(place);
    openParents(open);
    join(open);
  };
  // With nothing searched there is no layer to end, so lanes are written into the page's folds and can be folded by
  // hand.
  const openFor = (id: number): void => {
    if (!findBoard) return;
    const one = findMatches(findBoard, { text: "", filters: [], focus: { id, chain: false } });
    if (!one) return;
    openParents(one.open);
    if (result) return join(one.open);
    const { lanes, done } = one.open;
    setUnfolded((set) => mergeFolds({ ...folds, unfolded: set }, { ...NOTHING, done }).unfolded);
    setFoldedLanes(
      (set) => mergeFolds({ ...folds, foldedLanes: set }, { ...NOTHING, lanes }).foldedLanes,
    );
  };

  return {
    find,
    focus: state.focus,
    startFocus,
    endFocus,
    openMatch,
    openFor,
    folds: merged,
    hits: result?.hits,
    board: findBoard,
    foldLane,
    foldDone,
    holdWith,
    result,
    savedCurrent: saved.findCurrent,
    onSave,
  };
}

export interface ReleaseWalk {
  next: () => void;
  previous: () => void;
  /** Makes a match the current one: the card a chain starts on. `reveal` brings it into view and flashes it. */
  startAt: (token: string, reveal?: boolean) => void;
  /** For the box; none while the board is not searching. */
  result: SearchResult | undefined;
  /** For the board; none while it is not searching. With no match everything fades. */
  board: TeamsBoardFind | undefined;
}

/** The walk over the laid out matches. `reveal` brings the current one into view and flashes it. */
export function useReleaseWalk(
  { find, result, savedCurrent, onSave, openMatch }: ReleaseFind,
  board: Board | undefined,
  reveal: (target: FindTarget) => void,
): ReleaseWalk {
  const targets = useMemo(
    () => (board && result ? findTargets(board.layout, result.places) : []),
    [board, result],
  );
  // The match saved before a reload of the page is current again, without scrolling; so is the card just clicked.
  const [start, setStart] = useState(() =>
    savedCurrent ? { token: savedCurrent, reveal: false } : undefined,
  );
  const startAt = useCallback((token: string, reveal = false) => setStart({ token, reveal }), []);
  const walk = useFindWalk({ hits: result?.hits ?? NONE, targets, reveal, start });
  const current = walk.current?.token;
  const ready = board !== undefined;
  // Taken once: the walk goes on from there.
  useEffect(() => {
    if (ready && start) setStart(undefined);
  }, [ready, start]);
  useEffect(() => {
    if (ready && !start) onSave({ findCurrent: current });
  }, [ready, start, current, onSave]);
  // A step to a match folded away opens what hides it, in the same render as the step (062/FR-011).
  const step = (by: 1 | -1): void => {
    const tokens = targets.map((target) => target.token);
    const token = stepMatch(tokens, current, by);
    if (targets.find((target) => target.token === token)?.hidden) openMatch(token!);
    if (by > 0) walk.next();
    else walk.previous();
  };
  return {
    next: () => step(1),
    previous: () => step(-1),
    startAt,
    result: result && {
      // Folded or not, each match is one target; before the board is laid out the matches are still counted.
      count: targets.length || result.hits.size,
      position: walk.position,
      undrawn: result.undrawn,
      similarTo: result.similar ? find.state.text.trim() : undefined,
    },
    board: result && { lit: result.lit, lanes: result.open.lanes, done: result.open.done, current },
  };
}
