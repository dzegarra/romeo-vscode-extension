// Find and the filters on the Capacity planner (042/FR-001 to FR-006, FR-017; 062/FR-011, FR-012): what matches, what
// the board lights, the folds and "+N more" rows opened on top of the reader's, and the walk. Typed text opens what
// hides its matches; filters alone open only the match walked to. That layer is never saved nor sent to the host.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { appliedFilters, isFiltering, type TypesWith } from "../../core/find/filters.ts";
import { isSearch, type FindState } from "../../core/find/query.ts";
import { stepMatch } from "../../core/find/walk.ts";
import {
  findPeople,
  type PeopleFindBoard,
  type PeopleTarget,
} from "../../core/planner/people/find.ts";
import type { FoldGroup } from "../../core/planner/people/foldLevels.ts";
import type { SearchResult } from "../components/SearchField/SearchMatches.tsx";
import {
  CLOSED_ITEMS,
  type PeopleBoardFind,
  type PeopleFrame,
  type PeopleGroupModel,
} from "../components/PeopleBoard/PeopleBoard.tsx";
import { useFind, useFindWalk, type Find } from "../find/useFind.ts";
import { flashItem } from "../flash.ts";
import type { PlanItem } from "../plannerProtocol.ts";

type Keys = Readonly<Record<string, true>>;

/** The search's part of the page's saved state (042/FR-005). */
export interface CapacityFindSaved {
  find?: FindState;
  /** The current match, so it stays one after a reload of the page. */
  findCurrent?: string | undefined;
}

interface Options {
  /** The board's groups; none while it is not shown (loading, Members capacity). */
  groups: readonly PeopleGroupModel[] | undefined;
  items: readonly PlanItem[] | undefined;
  /** The plan's types and which have Effort, for the values and "None" of the filters. */
  types: PeopleFindBoard["types"];
  typesWith: TypesWith | undefined;
  addedFields: PeopleFindBoard["addedFields"];
  grouping: "team" | "person";
  saved: CapacityFindSaved;
  onSave: (change: CapacityFindSaved) => void;
  /** The reader's own folds and open rows, and their toggles. */
  folds: Keys;
  openRows: Keys;
  toggleFold: (key: string) => void;
  toggleRow: (key: string) => void;
  /** The board's scroller. */
  area: RefObject<HTMLDivElement | null>;
}

const NONE: ReadonlySet<string> = new Set();
/** Room left beside a match the walk scrolls to. */
const MARGIN = 40;
const FLASH_TRIES = 30;

/** What stays open until nothing is searched any more (062/FR-012). */
interface Kept {
  folds: ReadonlySet<string>;
  rows: ReadonlySet<string>;
}

const NOTHING: Kept = { folds: NONE, rows: NONE };

const added = (set: ReadonlySet<string>, more: Iterable<string>): ReadonlySet<string> => {
  const next = new Set([...set, ...more]);
  return next.size === set.size ? set : next;
};

const removed = (set: ReadonlySet<string>, key: string): ReadonlySet<string> => {
  if (!set.has(key)) return set;
  const next = new Set(set);
  next.delete(key);
  return next;
};

/** Folds and rows the reader closed by hand while this search is on: it does not open them again. */
interface Closed {
  search: string;
  folds: ReadonlySet<string>;
  rows: ReadonlySet<string>;
}

const flipped = (set: ReadonlySet<string>, key: string): ReadonlySet<string> => {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
};

export interface CapacityFind {
  find: Find;
  /** The board the search looks at: the filters' properties and values come from it. */
  filterBoard: PeopleFindBoard | undefined;
  /** For the box; none while the board is not searching. */
  result: SearchResult | undefined;
  /** For the board; none while it is not searching. With no match everything fades. */
  board: PeopleBoardFind | undefined;
  /** Filled by the board: where its cards are. */
  frame: RefObject<PeopleFrame | null>;
  next: () => void;
  previous: () => void;
  /** The folds and open rows the board is drawn with: the reader's and the search's. */
  folds: Keys;
  openRows: Keys;
  /** The reader's toggles; one the search opened stays open while it lasts. */
  toggleFold: (key: string) => void;
  toggleRow: (key: string) => void;
  /** The groups for the fold buttons of the corner: what the search holds open is no level of theirs. */
  foldable: (groups: readonly FoldGroup[]) => readonly FoldGroup[];
  /** The reader's open rows without the held ones. */
  ownRows: Keys;
}

export function useCapacityFind({
  groups,
  items,
  types,
  typesWith,
  addedFields,
  grouping,
  saved,
  onSave,
  folds,
  openRows,
  toggleFold: toggleOwnFold,
  toggleRow: toggleOwnRow,
  area,
}: Options): CapacityFind {
  const find = useFind({
    saved: saved.find,
    onSave: useCallback((state: FindState) => onSave({ find: state }), [onSave]),
  });
  const held = useMemo(
    () => (items ?? []).filter((item) => item.level === "requirement" || item.level === "bug"),
    [items],
  );
  const filterBoard = useMemo<PeopleFindBoard | undefined>(
    () =>
      groups
        ? { groups, items: held, closed: CLOSED_ITEMS, types, typesWith, addedFields }
        : undefined,
    [groups, held, types, typesWith, addedFields],
  );
  const result = useMemo(
    () => (filterBoard ? findPeople(filterBoard, find.state) : undefined),
    [filterBoard, find.state],
  );

  const search = `${grouping}|${find.state.text}`;
  const [closedState, setClosed] = useState<Closed>({ search, folds: NONE, rows: NONE });
  const closed = closedState.search === search ? closedState : { search, folds: NONE, rows: NONE };

  // `auto`: what the text opens now. `kept`: what the walk opened, and what the text opened while a filter was on, so
  // that removing one closes nothing.
  const filtering = appliedFilters(find.state.filters, addedFields).some(isFiltering);
  const searching = filtering || isSearch(find.state.text);
  const auto = result?.atOnce ? result : undefined;
  const [kept, setKept] = useState<Kept>(NOTHING);
  const open = (set: ReadonlySet<string> | undefined, by: ReadonlySet<string>): string[] =>
    [...(set ?? NONE)].filter((key) => !by.has(key));
  const nextKept = !searching
    ? NOTHING
    : filtering && auto
      ? {
          folds: added(kept.folds, open(auto.folds, closed.folds)),
          rows: added(kept.rows, open(auto.rows, closed.rows)),
        }
      : kept;
  if (nextKept.folds !== kept.folds || nextKept.rows !== kept.rows) setKept(nextKept);

  const heldFolds = open(added(auto?.folds ?? NONE, kept.folds), closed.folds);
  const heldRows = open(added(auto?.rows ?? NONE, kept.rows), closed.rows);
  const foldsKey = heldFolds.join("\n");
  const rowsKey = heldRows.join("\n");
  // The same object while what it says is the same: the board draws its lanes by it.
  const merged = useMemo(() => {
    if (!heldFolds.some((key) => key in folds)) return folds;
    const next: Record<string, true> = { ...folds };
    for (const key of heldFolds) delete next[key];
    return next as Keys;
    // `heldFolds` by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folds, foldsKey]);
  const rows = useMemo(() => {
    if (heldRows.every((key) => key in openRows)) return openRows;
    const next: Record<string, true> = { ...openRows };
    for (const key of heldRows) next[key] = true;
    return next as Keys;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRows, rowsKey]);

  // The toggles stay the same between draws, so a search draws no card again because of them.
  const now = useRef({
    heldFolds,
    heldRows,
    closed,
    folds,
    openRows,
    toggleOwnFold,
    toggleOwnRow,
  });
  now.current = { heldFolds, heldRows, closed, folds, openRows, toggleOwnFold, toggleOwnRow };
  const toggleFold = useCallback((key: string): void => {
    const { heldFolds: open, closed: by, folds: own, toggleOwnFold: toggle } = now.current;
    if (!open.includes(key) && !by.folds.has(key)) return toggle(key);
    // Opened by the search over the reader's fold: it cannot be folded until the search ends.
    if (!by.folds.has(key) && key in own) return;
    toggle(key);
    setClosed({ ...by, folds: flipped(by.folds, key) });
    setKept((old) => ({ ...old, folds: removed(old.folds, key) }));
  }, []);
  const toggleRow = useCallback((key: string): void => {
    const { heldRows: open, closed: by, openRows: own, toggleOwnRow: toggle } = now.current;
    if (!open.includes(key) && !by.rows.has(key)) return toggle(key);
    if (!by.rows.has(key) && !(key in own)) return;
    toggle(key);
    setClosed({ ...by, rows: flipped(by.rows, key) });
    setKept((old) => ({ ...old, rows: removed(old.rows, key) }));
  }, []);
  // Opens what hides a match the walk goes to (062/FR-011).
  const openMatch = ({ folds: hiding, row }: PeopleTarget): void => {
    const more = row === undefined ? [] : [row];
    setKept((old) => ({ folds: added(old.folds, hiding), rows: added(old.rows, more) }));
    setClosed({
      search,
      folds: hiding.reduce(removed, closed.folds),
      rows: more.reduce(removed, closed.rows),
    });
  };

  const foldable = (all: readonly FoldGroup[]): readonly FoldGroup[] =>
    heldFolds.length === 0 && heldRows.length === 0
      ? all
      : all.map((group) => ({
          ...group,
          fold:
            typeof group.fold === "string" && heldFolds.includes(group.fold) ? null : group.fold,
          lanes: group.lanes.map((lane) =>
            heldRows.includes(lane.key) ? { ...lane, hides: false } : lane,
          ),
        }));
  const ownRows =
    heldRows.length === 0
      ? openRows
      : (Object.fromEntries(
          Object.entries(openRows).filter(([key]) => !heldRows.includes(key)),
        ) as Keys);

  // The walk (042/FR-002). With text, the matches still drawn, a fold by hand aside; with filters alone, every match,
  // a hidden one to be opened when the walk goes to it (062/FR-011).
  const targets = useMemo(
    () =>
      (result?.targets ?? []).flatMap((target): (PeopleTarget & { hidden?: true })[] => {
        const hidden =
          target.folds.some((key) => key in merged) ||
          (target.row !== undefined && !(target.row in rows));
        if (!hidden) return [target];
        return result?.atOnce ? [] : [{ ...target, hidden: true }];
      }),
    [result, merged, rows],
  );
  const frame = useRef<PeopleFrame | null>(null);
  const flashing = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(flashing.current), []);
  const reveal = useCallback(
    ({ id }: PeopleTarget): void => {
      const el = area.current;
      const at = frame.current;
      const box = at?.boxes.get(id);
      if (!el || !at || !box) return;
      const top = at.axisH + box.y;
      const across =
        box.x >= el.scrollLeft + at.pinned && box.x + box.w <= el.scrollLeft + el.clientWidth;
      const down = top >= el.scrollTop + at.headH && top + box.h <= el.scrollTop + el.clientHeight;
      if (!across || !down) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollTo({
          ...(across ? {} : { left: Math.max(0, box.x - at.pinned - MARGIN) }),
          ...(down ? {} : { top: Math.max(0, top - at.headH - MARGIN) }),
          behavior: calm ? "auto" : "smooth",
        });
      }
      // The card may be drawn only once the scroll has moved the window.
      window.clearTimeout(flashing.current);
      const flash = (tries: number): void => {
        if (flashItem(id, el, { scroll: false }) || tries === 0) return;
        flashing.current = window.setTimeout(() => flash(tries - 1), 50);
      };
      flash(FLASH_TRIES);
    },
    [area],
  );

  const ready = groups !== undefined;
  // The match saved before a reload of the page is current again, without scrolling.
  const [start, setStart] = useState(() =>
    saved.findCurrent ? { token: saved.findCurrent, reveal: false } : undefined,
  );
  const walk = useFindWalk({ hits: result?.hits ?? NONE, targets, reveal, start });
  const current = walk.current;
  useEffect(() => {
    if (ready && start) setStart(undefined);
  }, [ready, start]);
  useEffect(() => {
    if (ready && !start) onSave({ findCurrent: current?.token });
  }, [ready, start, current?.token, onSave]);

  // What the search opens or closes above the view moves the board: the card nearest the middle stays where it was.
  const layer = `${foldsKey}\n\n${rowsKey}`;
  const before = useRef<{ layer: string; grouping: string; frame: PeopleFrame | null }>({
    layer,
    grouping,
    frame: null,
  });
  useLayoutEffect(() => {
    const was = before.current;
    const el = area.current;
    const at = frame.current;
    before.current = { layer, grouping, frame: at };
    if (!el || !at || !was.frame || was.layer === layer || was.grouping !== grouping) return;
    const middle = el.scrollTop + el.clientHeight / 2 - was.frame.axisH;
    let moved: number | undefined;
    let nearest = Infinity;
    for (const [id, box] of was.frame.boxes) {
      const next = at.boxes.get(id);
      const away = Math.abs(box.y - middle);
      if (!next || away >= nearest || away > el.clientHeight / 2) continue;
      nearest = away;
      moved = next.y - box.y;
    }
    if (moved) el.scrollTop += moved;
  });

  const board = useMemo<PeopleBoardFind | undefined>(
    () =>
      result && {
        cards: result.cards,
        lanes: result.lanes,
        groups: result.groups,
        current: current?.id,
      },
    [result, current?.id],
  );

  // A step to a match folded away opens what hides it, in the same render as the step.
  const step = (by: 1 | -1): void => {
    const token = stepMatch(
      targets.map((target) => target.token),
      current?.token,
      by,
    );
    const target = targets.find((t) => t.token === token);
    if (target?.hidden) openMatch(target);
    if (by > 0) walk.next();
    else walk.previous();
  };

  return {
    find,
    filterBoard,
    result: result && {
      count: targets.length || result.hits.size,
      position: walk.position,
      undrawn: result.undrawn,
      similarTo: result.similar ? find.state.text.trim() : undefined,
    },
    board,
    frame,
    next: () => step(1),
    previous: () => step(-1),
    folds: merged,
    openRows: rows,
    toggleFold,
    toggleRow,
    foldable,
    ownRows,
  };
}
