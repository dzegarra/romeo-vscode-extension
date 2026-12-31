// Find on the Release planner (042/FR-001 to FR-009): what matches, what the board lights, the folds the search adds and
// the walk. The added layer (lanes and finished groups) is never saved nor sent to the host; the Epics and Features a
// search opens are written into the page's own folds, and stay open.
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
import type { FindState } from "../../core/find/query.ts";
import {
  badgeCounts,
  findMatches,
  findTargets,
  keepParents,
  mergeFolds,
  type FindBoard,
  type FindFolds,
  type FindOpen,
  type FindResult,
} from "../../core/planner/find.ts";
import type { FindTarget } from "../../core/find/walk.ts";
import type { FindBoxResult } from "../components/FindBox/FindBox.tsx";
import type { TeamsBoardFind } from "../components/TeamsBoard/TeamsBoard.tsx";
import { useFind, useFindWalk, type Find } from "../find/useFind.ts";
import type { PlanItem } from "../plannerProtocol.ts";
import type { Board, BoardModel } from "./board.ts";

/** The search's part of the page's saved state (042/FR-005). */
export interface FindSaved {
  find?: FindState;
  /** The current match, so it stays one after a reload of the page. */
  findCurrent?: string | undefined;
}

type Set_<T> = Dispatch<SetStateAction<ReadonlySet<T>>>;

interface Options {
  model: BoardModel | undefined;
  /** The plan's items: the lanes' own carry no assignee. */
  items: readonly PlanItem[] | undefined;
  releaseKey: string;
  saved: FindSaved;
  onSave: (change: FindSaved) => void;
  /** The page's own folds. */
  folds: FindFolds;
  setOpen: Set_<number>;
  setGroupsOpen: Set_<number>;
  setUnfolded: Set_<string>;
  setFoldedLanes: Set_<string>;
}

const NONE: ReadonlySet<string> = new Set();
const NOTHING: FindOpen = {
  cards: new Set(),
  groups: new Set(),
  lanes: new Set(),
  done: new Set(),
};

/** Changes only when the matches or what hides them do. */
const keyOf = (result: FindResult | undefined): string =>
  result
    ? [result.hits, result.open.cards, result.open.groups, result.open.lanes, result.open.done]
        .map((set) => [...set].join())
        .join(";")
    : "";

const without = <T>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
  if (!set.has(value)) return set;
  const next = new Set(set);
  next.delete(value);
  return next;
};

export interface ReleaseFind {
  find: Find;
  /** The folds the board is laid out with: the page's and the search's. */
  folds: FindFolds;
  /** The matches, while there are some: the arrows that name none fade. */
  hits: ReadonlySet<string> | undefined;
  badgeRows: ReturnType<typeof badgeCounts>;
  /** Unticking a badge keeps what it opened (042/FR-007, PLANNER-152). */
  toggleBadge: Find["toggleBadge"];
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
  releaseKey,
  saved,
  onSave,
  folds,
  setOpen,
  setGroupsOpen,
  setUnfolded,
  setFoldedLanes,
}: Options): ReleaseFind {
  const find = useFind({
    saved: saved.find,
    onSave: useCallback((state: FindState) => onSave({ find: state }), [onSave]),
  });
  const findBoard = useMemo<FindBoard | undefined>(
    () =>
      model && items
        ? { lanes: model.lanes, items: new Map(items.map((item) => [item.id, item])) }
        : undefined,
    [model, items],
  );
  const result = useMemo(
    () => (findBoard ? findMatches(findBoard, find.state) : undefined),
    [findBoard, find.state],
  );
  const badgeRows = useMemo(
    () => (findBoard ? badgeCounts(findBoard, find.state.badges) : []),
    [findBoard, find.state.badges],
  );

  const key = keyOf(result);
  const [layer, setLayer] = useState({ key: "", release: "", open: NOTHING });
  const apply = (): void => {
    const open = result?.open ?? NOTHING;
    setLayer({ key, release: releaseKey, open });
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

  const merged = mergeFolds(folds, { ...layer.open, cards: NOTHING.cards, groups: NOTHING.groups });

  const { toggleBadge: toggle } = find;
  const ticked = find.state.badges;
  const toggleBadge = useCallback<Find["toggleBadge"]>(
    (badge) => {
      if (ticked.includes(badge)) {
        const { lanes, done } = layer.open;
        setUnfolded(
          (set) => mergeFolds({ ...folds, unfolded: set }, { ...NOTHING, done }).unfolded,
        );
        setFoldedLanes(
          (set) => mergeFolds({ ...folds, foldedLanes: set }, { ...NOTHING, lanes }).foldedLanes,
        );
      }
      toggle(badge);
    },
    [ticked, layer.open, folds, toggle, setUnfolded, setFoldedLanes],
  );

  // A lane or a group the page had open is the reader's: it leaves the layer too.
  const foldLane = (team: string): void => {
    if (folds.foldedLanes.has(team)) return;
    setFoldedLanes((set) => new Set([...set, team]));
    setLayer((old) => ({
      ...old,
      open: { ...old.open, lanes: without(old.open.lanes, team) as Set<string> },
    }));
  };
  const foldDone = (done: string): void => {
    if (!folds.unfolded.has(done)) return;
    setUnfolded((set) => without(set, done));
    setLayer((old) => ({
      ...old,
      open: { ...old.open, done: without(old.open.done, done) as Set<string> },
    }));
  };

  return {
    find,
    folds: merged,
    hits: result && result.hits.size > 0 ? result.hits : undefined,
    badgeRows,
    toggleBadge,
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
  /** For the box; none while the board is not searching. */
  result: FindBoxResult | undefined;
  /** For the board; none while nothing matched, so nothing fades. */
  board: TeamsBoardFind | undefined;
}

/** The walk over the laid out matches. `reveal` brings the current one into view and flashes it. */
export function useReleaseWalk(
  { result, savedCurrent, onSave }: ReleaseFind,
  board: Board | undefined,
  reveal: (target: FindTarget) => void,
): ReleaseWalk {
  const targets = useMemo(
    () => (board && result ? findTargets(board.layout, result.hits) : []),
    [board, result],
  );
  // The match saved before a reload of the page is current again, without scrolling.
  const [start, setStart] = useState(() =>
    savedCurrent ? { token: savedCurrent, reveal: false } : undefined,
  );
  const walk = useFindWalk({ hits: result?.hits ?? NONE, targets, reveal, start });
  const current = walk.current?.token;
  const ready = board !== undefined;
  useEffect(() => {
    if (ready) setStart(undefined);
  }, [ready]);
  useEffect(() => {
    if (ready && !start) onSave({ findCurrent: current });
  }, [ready, start, current, onSave]);
  return {
    next: walk.next,
    previous: walk.previous,
    result: result && {
      // A match folded away by hand is not walked; with none drawn the matches are still counted.
      count: targets.length || result.hits.size,
      position: walk.position,
      undrawn: result.undrawn,
    },
    board:
      result && result.hits.size > 0
        ? { lit: result.lit, lanes: result.open.lanes, done: result.open.done, current }
        : undefined,
  };
}
