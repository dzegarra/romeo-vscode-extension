import { unitSuffix, type LoadMeterModel } from "../components/LoadMeter/LoadMeter.tsx";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  startTransition,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { nowPosition } from "../../core/board/timeScale.ts";
import { dayOfDate, type Day } from "../../core/planner/dates.ts";
import { PINNED_MIN_W } from "../../core/planner/geometry.ts";
import { todayLeft } from "../../core/planner/scrollToday.ts";
import {
  foldStep,
  unfoldStep,
  type FoldGroup,
  type FoldStep,
} from "../../core/planner/people/foldLevels.ts";
import { BoardCorner } from "../components/BoardCorner/BoardCorner.tsx";
import { BoardZoom } from "../components/BoardZoom/BoardZoom.tsx";
import type { Density } from "../components/DensityToggle/DensityToggle.tsx";
import { CLOSED_ITEMS } from "../components/PeopleBoard/PeopleBoard.tsx";
import { MembersCorner } from "./MembersCorner.tsx";
import {
  CapacityFooter,
  CapacityHeader,
  EditingLine,
  PopoverPanel,
  ChangeLogPanel,
  EstimateCard,
  MoveDialog,
  PeopleBoard,
  HoverCardHost,
  type HoverTarget,
  SharedCapacity,
  SharedCapacityLegend,
  SprintOverlapNotice,
  ViewState,
} from "../components/index.ts";
import { DragGhost } from "../components/DragLayer/DragLayer.tsx";
import type { PlannerHostMessage, PlannerMessage, PlannerModel } from "../plannerProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { PhotoKeysProvider } from "../avatars.tsx";
import { TeamPaletteProvider } from "../teamPalette.tsx";
import { createPageStore } from "../pageStore.ts";
import { renderCapacityCard } from "./capacityCard.tsx";
import { buildCapacityBoard, PEOPLE_LABELS, type CapacityBoardModel } from "./capacityBoard.ts";
import { keepBoard, keepEqual } from "./stableModel.ts";
import { CapacitySettingsPopover } from "./CapacitySettingsPopover.tsx";
import { useCapacityDrag } from "./useCapacityDrag.ts";
import { attachPan } from "./usePlannerScroll.ts";
import { capacityUi, useCapacityUi } from "./capacityUiStore.ts";
import { useCalendar } from "./useCalendar.ts";
import { useSharedCapacity } from "./useSharedCapacity.ts";
import { outsideTip } from "./releaseOutside.ts";
import { useOverlapFold } from "./overlapFold.ts";
import { useCapacityZoom, ZOOM_KEY } from "./useCapacityZoom.ts";
import type { SprintOverlap } from "../../core/planner/cadences.ts";

const NO_OVERLAPS: readonly SprintOverlap[] = [];
import { usePlannerWrite } from "./usePlannerWrite.ts";
import { BoardFilter } from "../components/BoardFilter/BoardFilter.tsx";
import { FilterChips } from "../components/FilterChips/FilterChips.tsx";
import { FindBox } from "../components/FindBox/FindBox.tsx";
import { peopleProperties, peopleValues } from "../../core/planner/people/find.ts";
import { useFilters } from "../find/useFilters.tsx";
import { useCapacityFind, type CapacityFindSaved } from "./useCapacityFind.ts";
import { PlannerNotes, useLockedHint } from "./PlannerNotes.tsx";

const send = (m: PlannerMessage): void => vsCodeApi().postMessage(m);
/** The host keeps at most this many folded keys per list. */
const MAX_FOLDED = 500;
const NO_IDS: ReadonlySet<number> = new Set();
const NO_KEYS: readonly string[] = [];
const keysOfFolds = (keys: readonly string[]): Readonly<Record<string, true>> =>
  Object.fromEntries(keys.map((k) => [k, true as const]));
/** Folds with the same keys: the board keeps the object it has. */
const sameKeys = (
  a: Readonly<Record<string, true>>,
  b: Readonly<Record<string, true>>,
): boolean => {
  if (a === b) return true;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => k in b);
};
/** The longest a pending mark waits for the plan that follows its write. */
const MARK_WAIT_MS = 30_000;
/** How long the cards slide after the plan that follows a write (the Release planner's MOVE_MS). */
const MOVE_MS = 400;

type PlanMessage = PlannerModel;
type CapacityMessage = Extract<PlannerHostMessage, { type: "capacity" }>;

interface Saved extends CapacityFindSaved {
  open?: string[];
  /** The Members capacity view (045) is the one shown. */
  members?: boolean;
  /** The width of the pinned columns, one for the three views (051/FR-019). */
  labelWidth?: number;
  /** The scroll position of each view; they share one scroller with different scales (051/FR-007, FR-008). */
  left?: { board?: number; members?: number };
  /** The zoom of the three views, px per day (058). */
  pxPerDay?: number;
  /** The density of the three views; none: normal. */
  density?: Density;
}

export interface CapacityPlannerProps {
  /** The local day, for tests and stories (a fixed "today"). */
  today?: Day;
}

/**
 * The Capacity planner's page (035): the header and the People board, from the plan the host sends and the capacity it
 * reads while this page is shown. The same bundle as the Release planner, booted with `view: "capacity"`.
 */
/** The pause before the folds and open people are sent to the host (056/T023). */
const KEEP_DELAY_MS = 300;

export function CapacityPlanner({ today: fixedToday }: CapacityPlannerProps) {
  const [page] = useState(() => createPageStore<PlanMessage>((m) => vsCodeApi().postMessage(m)));
  // Slices of the model, not the whole (056/D5): each part keeps its object through the store's `replaceEqualDeep`.
  const plan = page.usePage((m) => m.plan);
  const options = page.usePage((m) => m.options);
  const footer = page.usePage((m) => m.footer);
  const workingHours = page.usePage((m) => m.workingHours);
  const teamPalette = page.usePage((m) => m.teamPalette);
  const hasModel = page.usePage(() => true) === true;
  const [capacity, setCapacity] = useState<CapacityMessage | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [saved, setSaved] = useVsCodeState<Saved>({});
  // Folds, open rows and people, hours held on the bars and marks live in the page's UI store (056/D2); a page opening
  // starts it from the rows kept in the page's saved state.
  useState(() => capacityUi.getState().reset(saved.open));
  // The open rows are read by the board and the page's save only (056/T024): a Show more never rebuilds the model.
  const openRows = useCapacityUi((s) => s.openRows);
  // The third value of the view switch (045): the Members capacity view; By team and By person are the host's `grouping`.
  const [members, setMembers] = useState(saved.members === true);
  const [density, setDensity] = useState<Density>(saved.density ?? "normal");
  // The popover under the header, as the Sprint timeline's and the Release planner's: the settings (view options) or,
  // in Members capacity, the legend.
  const [panel, setPanel] = useState<"settings" | "legend" | "log" | undefined>();
  // Counts the openings of the settings: each one starts from a fresh form, and the last one stays to leave with its transition.
  const [settingsRun, setSettingsRun] = useState(0);
  const legendRef = useRef<HTMLButtonElement>(null);
  const settingsRef = useRef<HTMLButtonElement>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  // The Changes panel (035/FR-014): the planner's change log of the release.
  const logRef = useRef<HTMLButtonElement>(null);
  // The capacity read runs (the host says so); the footer and Refresh show it.
  const [capacityBusy, setCapacityBusy] = useState(false);
  const today = fixedToday ?? dayOfDate(new Date());
  // The Now line follows the working hours; a fixed day (tests, stories) has it in the middle of the day.
  const now = fixedToday === undefined ? nowPosition(new Date(), workingHours) : fixedToday + 0.5;
  const write = usePlannerWrite(send);
  const { onHost } = write;
  // The estimate editor (035/FR-016): open on a card; `writing` once Enter sent the value, until the write is over.
  const [editing, setEditing] = useState<number | undefined>();
  const [writing, setWriting] = useState<{ id: number; seen: boolean } | undefined>();
  const area = useRef<HTMLDivElement | null>(null);
  // The same element as state, for the virtual lists (037 FR-006), which watch its scroll.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const areaRef = useCallback((el: HTMLDivElement | null) => {
    area.current = el;
    setScroller(el);
  }, []);
  // The cards of a drop keep a pending mark from the drop (the host reads them before its dialog) until the reloaded
  // plan shows them in place, as the Release planner's do; an error, the dialog or a wait of MARK_WAIT_MS ends it.
  const [marked, setMarked] = useState<ReadonlySet<number>>(NO_IDS);
  const markUntil = useRef(0);
  // After a write the plan that follows slides the cards to their new places, for a moment.
  const [moved, setMoved] = useState(0);
  const loadingNow = useRef(true);

  useEffect(() => {
    setSaved({ open: Object.keys(openRows), members });
  }, [openRows, members, setSaved]);
  const shared = useSharedCapacity({
    active: members,
    send,
    plan,
    capacity,
    today,
    error,
    locked: write.locked,
  });
  const calendar = useCalendar({
    send,
    today,
    shared,
    members,
    capacity,
    capacityBusy,
  });
  const onCalendar = calendar.onHost;
  // The page names people by identity id; their photos are kept by graph descriptor (016). Kept while equal: a new plan
  // with the same people draws no avatar.
  const lastPhotoKeys = useRef<Readonly<Record<string, string>>>({});
  const photoKeys = useMemo(() => {
    const keys: Record<string, string> = { ...shared.photos };
    for (const { assignee } of plan?.items ?? [])
      if (assignee?.photo) keys[assignee.key] = assignee.photo;
    for (const p of capacity?.people ?? []) if (p.photo) keys[p.key] = p.photo;
    return (lastPhotoKeys.current = keepEqual(lastPhotoKeys.current, keys));
  }, [shared.photos, plan?.items, capacity?.people]);
  const onShared = shared.onHost;
  const { membership } = shared;
  // The hook makes a new `join` at every draw: the board's model must not follow it (056/D2).
  const joinRef = useRef(shared.join);
  joinRef.current = shared.join;
  const onJoin = useCallback<typeof shared.join>((edit, hours) => joinRef.current(edit, hours), []);
  useHostMessages(
    useCallback(
      (data: unknown) => {
        if ((data as { type?: unknown } | null)?.type === "model") {
          // Before the store takes the plan, and drawn at once: the slide needs `moved` set when the plan draws.
          if (Date.now() < markUntil.current && !loadingNow.current) {
            markUntil.current = 0;
            setMarked(NO_IDS);
            flushSync(() => setMoved((n) => n + 1));
          }
          setError(undefined);
        }
        if (page.receive(data)) return;
        const m = data as PlannerHostMessage | undefined;
        if (m && onHost(m)) return;
        if (m && onShared(m)) return;
        if (m && onCalendar(m)) return;
        switch (m?.type) {
          case "capacity":
            setCapacity(m);
            break;
          case "capacityLoading":
            setCapacityBusy(m.loading);
            break;
          case "loading":
            loadingNow.current = m.loading;
            setLoading(m.loading);
            break;
          case "error":
            setError(m.message);
            setWriting(undefined);
            setMarked(NO_IDS);
            break;
          default:
            break;
        }
      },
      [onHost, onShared, onCalendar, page],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
    send({ type: "capacityNeeded", visible: true });
  }, []);

  // The legend belongs to Members capacity: leaving the view closes it.
  useEffect(() => {
    if (!members) setPanel((p) => (p === "legend" ? undefined : p));
  }, [members]);

  // The reader's pick shows in the render that follows the click, inside the transition (056/D6): the page store holds
  // the host's `grouping` and is not part of it. The host's next plan has the kept value, and the pick is dropped then.
  const [picked, setPicked] = useState<"team" | "person" | undefined>();
  const hostGrouping = options?.grouping ?? "team";
  const grouping = picked ?? hostGrouping;
  useEffect(() => {
    if (picked !== undefined && hostGrouping === picked) setPicked(undefined);
  }, [picked, hostGrouping]);
  const setGrouping = (value: "team" | "person" | "members"): void => {
    // One step (056/D6): the board of the other view draws once, without holding the click.
    if (value !== "members") {
      send({ type: "setOptions", options: [{ name: "grouping", value }] });
      calendar.setListOpen(false);
    }
    startTransition(() => {
      setMembers(value === "members");
      if (value !== "members") setPicked(value);
    });
  };
  // Folds are per view (051/FR-003): By team folds activity groups, By person folds people.
  const foldName = grouping === "person" ? "foldedPeople" : "foldedActivities";
  // The host's folds (kept per view) seed the store on the first plan and on a view switch only; a later message, the
  // echo of a fold included, never overwrites what the reader did (056/T023).
  const seeded = useRef<string | undefined>(undefined);
  // The last value the page kept per option: the plan the page holds still has the host's older one (no echo).
  const kept = useRef<Map<string, string[]>>(new Map());
  const hasOptions = options !== undefined;
  const hostFolds = options?.[foldName];
  const hostOpen = options?.openMembers;
  const viewFolds = kept.current.get(foldName) ?? hostFolds ?? NO_KEYS;
  // The folds of the view shown: the store's once it was seeded for it; in the render of a switch, the view's own, so
  // the board draws once (the store follows in the layout effect below with the same keys).
  const storeFolds = useCapacityUi((s) => s.folds);
  const wanted = seeded.current === foldName || !hasOptions ? storeFolds : keysOfFolds(viewFolds);
  const foldsRef = useRef(wanted);
  if (!sameKeys(foldsRef.current, wanted)) foldsRef.current = wanted;
  const folds = foldsRef.current;
  useLayoutEffect(() => {
    if (!hasOptions || seeded.current === foldName) return;
    seeded.current = foldName;
    capacityUi.getState().setFolds(kept.current.get(foldName) ?? hostFolds ?? []);
    capacityUi.getState().setPeople(kept.current.get("openMembers") ?? hostOpen ?? []);
  }, [hasOptions, foldName, hostFolds, hostOpen]);
  // What the page keeps is sent after a pause, the last value winning; the board does not wait for it.
  const keep = useRef<Map<string, string[]>>(new Map());
  const keepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flushKept = useCallback((): void => {
    clearTimeout(keepTimer.current);
    keepTimer.current = undefined;
    const options = [...keep.current].map(([name, value]) => ({
      name: name as "foldedActivities" | "foldedPeople" | "openMembers",
      value,
    }));
    keep.current.clear();
    if (options.length > 0) send({ type: "setOptions", options });
  }, []);
  useEffect(() => flushKept, [flushKept]);
  const keepOption = useCallback(
    (name: string, value: string[]): void => {
      keep.current.set(name, value.slice(-MAX_FOLDED));
      kept.current.set(name, value.slice(-MAX_FOLDED));
      clearTimeout(keepTimer.current);
      keepTimer.current = setTimeout(flushKept, KEEP_DELAY_MS);
    },
    [flushKept],
  );
  // One handler for every group (056/D2): it reads the folds from the store, so the board's props stay the same
  // between folds.
  const onOpenMembers = useCallback(
    (ids: string[]): void => keepOption("openMembers", ids),
    [keepOption],
  );
  const toggleFold = useCallback(
    (key: string): void => {
      capacityUi.getState().toggleFold(key);
      const next = Object.keys(capacityUi.getState().folds);
      // At most 500 keys, the oldest dropped, so the host's validation never rejects it.
      if (next.length > MAX_FOLDED) capacityUi.getState().setFolds(next.slice(-MAX_FOLDED));
      keepOption(foldName, next);
    },
    [foldName, keepOption],
  );
  const [overlapFolded, toggleOverlap, unfoldOverlap] = useOverlapFold(
    plan?.overlaps ?? NO_OVERLAPS,
  );
  // The zoom (058): one value for the three views; the pinned columns do not scale, so they are where the days start.
  const pinnedW = Math.max(saved.labelWidth ?? PINNED_MIN_W, PINNED_MIN_W);
  const view = members ? "members" : "board";
  const left = useRef<{ board?: number; members?: number }>({ ...saved.left });
  const zoom = useCapacityZoom({
    saved: saved.pxPerDay,
    onChange: (pxPerDay) => setSaved({ pxPerDay }),
    scroller,
    laneStart: pinnedW,
    // The position kept for the view that is not shown follows the days' new width.
    rescale: (ratio) => {
      const other = view === "members" ? "board" : "members";
      const kept = left.current[other];
      if (kept !== undefined) left.current[other] = kept * ratio;
    },
  });
  const pxPerDay = zoom.px;
  const lastBoard = useRef<CapacityBoardModel | undefined>(undefined);
  const board = useMemo(() => {
    if (!plan) return undefined;
    const built = buildCapacityBoard({
      plan,
      ...(capacity ? { capacity } : {}),
      grouping,
      today,
      pxPerDay,
      membership,
      onJoin,
    });
    // A group, lane, cell or card that did not change keeps its object (056/D5).
    lastBoard.current = keepBoard(lastBoard.current, built);
    return lastBoard.current;
  }, [plan, capacity, grouping, today, pxPerDay, membership, onJoin]);
  // Scroll (051/FR-007, FR-008): the first time each view is shown it opens on today; afterwards on its saved position.
  const placed = useRef({ board: false, members: false });
  const sharedFrom = shared.model?.from;
  const viewReady = members ? sharedFrom !== undefined : board !== undefined;
  const boardDates = board?.axisDates;
  // The days of the view shown: where today is on them, and whether it is one of them.
  const firstDay = members ? sharedFrom : boardDates?.start;
  const lastDay = members ? shared.model?.to : boardDates?.end;
  const canToday =
    firstDay !== undefined && lastDay !== undefined && today >= firstDay && today <= lastDay;
  const leftOfToday = (el: HTMLElement): number | undefined =>
    todayLeft({
      today,
      from: firstDay ?? today,
      to: lastDay ?? today,
      pxPerWeek: pxPerDay * 7,
      labelW: pinnedW,
      viewW: el.clientWidth,
    });
  const leftOfTodayRef = useRef(leftOfToday);
  leftOfTodayRef.current = leftOfToday;
  const scrollToToday = useCallback((): void => {
    const el = area.current;
    const at = el ? leftOfTodayRef.current(el) : undefined;
    if (!el || at === undefined) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: at, behavior: calm ? "auto" : "smooth" });
  }, []);
  useEffect(() => {
    const el = scroller;
    if (!el || !viewReady) return;
    const keep = left.current[view];
    if (keep !== undefined) el.scrollLeft = keep;
    else if (!placed.current[view]) {
      const at = leftOfTodayRef.current(el);
      el.scrollLeft = at ?? 0;
      if (at !== undefined) left.current[view] = at;
    } else el.scrollLeft = 0;
    placed.current[view] = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => setSaved({ left: { ...left.current } });
    const onScroll = () => {
      left.current[view] = el.scrollLeft;
      clearTimeout(timer);
      timer = setTimeout(flush, 200);
    };
    el.addEventListener("scroll", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
      flush();
    };
    // Only the first show of a view places it; later changes of the plan keep the position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroller, view, viewReady]);
  const applyStep = (step: FoldStep, direction: "fold" | "unfold"): void => {
    const ui = capacityUi.getState();
    const now = Object.keys(step.kind === "rows" ? ui.openRows : ui.folds);
    const changed = new Set(step.keys);
    const adds = (direction === "fold") === (step.kind === "folds");
    const next = adds
      ? [...now.filter((k) => !changed.has(k)), ...step.keys]
      : now.filter((k) => !changed.has(k));
    if (step.kind === "rows") ui.setRows(next);
    else {
      ui.setFolds(next);
      keepOption(foldName, next);
    }
  };
  const openPeople = useCallback(
    (ids: string[]): void => {
      capacityUi.getState().setPeople(ids);
      keepOption("openMembers", ids);
    },
    [keepOption],
  );
  const sharedPeople = shared.model?.people;
  const peopleIds = useMemo(() => (sharedPeople ?? []).map((p) => p.id), [sharedPeople]);
  const membersCorner = useMemo(
    () => (
      <MembersCorner
        people={peopleIds}
        canToday={canToday}
        onToday={scrollToToday}
        onPeople={openPeople}
      />
    ),
    [peopleIds, canToday, scrollToToday, openPeople],
  );
  // A drag on the empty space of every view pans the board both ways, as in the Release planner; draggable cards
  // (`data-nopan`), bars, band handles and write marks keep their own presses.
  useEffect(
    () =>
      scroller ? attachPan(scroller, undefined, "[data-bar], [data-keep], [data-mark]") : undefined,
    [scroller],
  );
  // Dropping a card on a person's lane or a pool, or on its own lane (035/FR-015).
  const nameOf = useCallback(
    (key: string): string =>
      capacity?.people?.find((p) => p.key === key)?.name ??
      plan?.items.find((i) => i.assignee?.key === key)?.assignee?.name ??
      key,
    [capacity, plan],
  );
  const pbiMode = capacity?.mode === "pbiEstimates";
  const editingPlan = !write.locked;
  const idle = editingPlan && write.dialog === null && write.progress === undefined;
  // A drag on a locked plan says so (059/FR-011); with a dialog or a write it stays silent.
  const dragLocked = write.locked && write.dialog === null && write.progress === undefined;
  const hint = useLockedHint(write.locked);
  const drag = useCapacityDrag({
    enabled: idle,
    locked: dragLocked,
    onLockedDrag: hint.show,
    area,
    mode: capacity?.mode,
    lanes: board?.dropLanes,
    nameOf,
    itemOf: (id) => {
      const item = plan?.items.find((i) => i.id === id);
      if (!item || item.lane === undefined) return undefined;
      const activity = capacity?.itemActivities?.[String(id)];
      return {
        title: item.title,
        team: item.lane,
        sprint: item.iterationPath.split("\\").pop() ?? item.iterationPath,
        ...(item.assignee ? { assignee: item.assignee.key } : {}),
        ...(activity ? { activity } : {}),
      };
    },
    onAssign: (id, person, sprint) => {
      setMarked(new Set([id]));
      send({ type: "assignDrop", ids: [id], ...(person ? { person } : {}), sprint });
    },
    onMove: (id, team, sprint) => {
      const found = plan?.cadences
        .filter((c) => c.teams.includes(team))
        .flatMap((c) => c.sprints)
        .find((sp) => (sp.teamNames?.[team] ?? sp.name) === sprint);
      if (!found) return;
      setMarked(new Set([id]));
      write.drop(id, team, found.start);
    },
  });
  // The dialog asks: no mark while it is open (Cancel writes nothing).
  useEffect(() => {
    if (write.dialog) setMarked(NO_IDS);
  }, [write.dialog]);
  // The write runs: its cards are marked, and stay so until the plan that follows.
  const waiting = write.pending.size > 0;
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (waiting) setMarked((h) => new Set([...h, ...write.pending]));
    else if (wasWaiting.current) markUntil.current = Date.now() + MARK_WAIT_MS;
    wasWaiting.current = waiting;
  }, [waiting, write.pending]);
  // No plan came (the reload failed, or the host answered nothing): the marks go anyway.
  useEffect(() => {
    if (waiting || marked.size === 0) return undefined;
    const timer = window.setTimeout(() => setMarked(NO_IDS), MARK_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, marked]);
  useEffect(() => {
    if (moved === 0) return undefined;
    const timer = window.setTimeout(() => setMoved(0), MOVE_MS);
    return () => window.clearTimeout(timer);
  }, [moved]);
  const pending = useMemo(
    () => (marked.size === 0 ? write.pending : new Set([...marked, ...write.pending])),
    [marked, write.pending],
  );
  const estimateOf = (id: number): number | undefined =>
    capacity?.loads.find((l) => l.item.id === id && l.team !== undefined)?.item.amount;
  const estimateLabel =
    capacity?.estimateFields?.find((f) => f.ref === capacity.settings?.estimateField)?.name ??
    capacity?.estimateFields?.find((f) => f.role)?.name ??
    "Estimate";
  // The editor closes once its write is over (the host's `pending` list empties).
  useEffect(() => {
    if (!writing) return;
    if (write.pending.has(writing.id)) {
      if (!writing.seen) setWriting({ ...writing, seen: true });
    } else if (writing.seen) {
      setWriting(undefined);
      setEditing(undefined);
    }
  }, [write.pending, writing]);
  useEffect(() => {
    if (write.locked) setEditing(undefined);
  }, [write.locked]);
  const writeEstimate = (id: number, value: number | undefined): void => {
    // Unchanged: just close; the host is not asked.
    if ((value ?? null) === (estimateOf(id) ?? null)) return setEditing(undefined);
    setWriting({ id, seen: false });
    send({ type: "estimateWrite", id, value: value ?? null });
  };
  // The props of the board's rows and cards stay the same between draws, so a fold or a window change leaves them (056/D2).
  const unit = board?.unit;
  const overText = useCallback(
    (meter: LoadMeterModel): string =>
      `${String(Math.round((meter.planned + (meter.done ?? 0) - meter.capacity) * 10) / 10)}${unitSuffix(unit ?? "d")}`,
    [unit],
  );
  const openItem = useCallback((id: number): void => send({ type: "openItem", id }), []);
  const drawEstimate = (id: number): ReactNode =>
    editing === id ? (
      <EstimateCard
        value={estimateOf(id)}
        label={estimateLabel}
        writing={writing?.id === id}
        onWrite={(value) => writeEstimate(id, value)}
        onCancel={() => setEditing(undefined)}
      />
    ) : undefined;
  const drawEstimateRef = useRef(drawEstimate);
  drawEstimateRef.current = drawEstimate;
  // Changes only with the editor's state, so the cards stay as they are while it is closed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const renderEstimate = useCallback(
    (id: number) => drawEstimateRef.current(id),
    [editing, writing],
  );
  const toggleRow = useCallback((key: string): void => capacityUi.getState().toggleRow(key), []);

  // The search and the filters (042/FR-017, 062/FR-025): Members capacity has no cards, so no box, button or chips;
  // they are back with the other views.
  const finding = useCapacityFind({
    groups: members || (loading && !plan) || board?.note ? undefined : board?.groups,
    items: plan?.items,
    types: plan?.types,
    typesWith: plan?.typesWith,
    grouping,
    saved,
    onSave: setSaved,
    folds,
    openRows,
    toggleFold,
    toggleRow,
    area,
  });
  const filterRef = useRef<HTMLButtonElement>(null);
  const filters = useFilters({
    filters: finding.find.state.filters,
    board: finding.filterBoard,
    findProperties: peopleProperties,
    findValues: peopleValues,
    types: plan?.types,
    items: plan?.items,
    readTypes:
      plan && plan.typesWith === undefined ? () => send({ type: "filterTypesNeeded" }) : undefined,
  });
  // One level per press (the corner of the board), from what is open and in view.
  const foldGroups = useMemo<FoldGroup[]>(
    () =>
      (board?.groups ?? []).map((g) => ({
        section: g.section,
        fold: g.fold,
        lanes: g.lanes.map((l) => ({
          key: l.key,
          hides: l.cells.some((c) => c.items.length > CLOSED_ITEMS),
        })),
      })),
    [board?.groups],
  );
  const foldState = { folds, openRows: finding.ownRows };
  const levels = finding.foldable(foldGroups);
  const nextFold = foldStep(levels, foldState);
  const nextUnfold = unfoldStep(levels, foldState);

  // The footer (035/FR-017): progress at the left; warnings, quiet notes, errors and unsaved edits at the right.
  const off = !board?.modeLabel;
  const progress =
    write.text ||
    (marked.size > 0 && !write.dialog
      ? "Checking the move…"
      : shared.writing
        ? "Writing capacity…"
        : capacityBusy
          ? "Reading capacity…"
          : loading
            ? (footer ?? "")
            : "");
  const warnings: { text: string; title?: string }[] = [];
  const notes: { text: string; title?: string }[] = [];
  if (board && !off) {
    if (!members && grouping === "person" && board.unassigned > 0)
      warnings.push({ text: `${board.unassigned} unassigned · at the bottom` });
    if (!members && grouping === "team" && board.withoutActivity > 0)
      warnings.push({ text: `${board.withoutActivity} without activity` });
    if (capacity?.assignedOutside) {
      const n = capacity.assignedOutside;
      warnings.push({
        text: `${n} ${n === 1 ? "item" : "items"} assigned outside`,
        title: outsideTip(capacity),
      });
    }
    const unmatched = capacity?.mode === "pbiEstimates" ? (capacity.unmatched ?? 0) : 0;
    if (!members && unmatched > 0)
      notes.push({
        text: `${unmatched} activity ${unmatched === 1 ? "rule matches" : "rules match"} nothing`,
      });
    if (!members && board.noVelocity.length > 0)
      notes.push({
        text: "No velocity yet",
        title: `No velocity yet: ${board.noVelocity.join(", ")}`,
      });
  }
  // "n capacity edits not saved": the click scrolls to the first bar (or days-off row) whose write failed.
  const showUnsaved = (): void => {
    const key = Object.entries(shared.writeStates).find(([, w]) => w.state === "notSaved")?.[0];
    if (!key || !area.current) return;
    const parts = key.split("|");
    const [person, team, sprint] = parts;
    // A copy of days off has a key of its own (`person|copyOff|n`): its row is the person's.
    const sel =
      parts.length === 3 && team !== "copyOff"
        ? `[data-bar][data-person="${CSS.escape(person ?? "")}"][data-team="${CSS.escape(team ?? "")}"][data-sprint="${CSS.escape(sprint ?? "")}"]`
        : `[data-person="${CSS.escape(person ?? "")}"]`;
    area.current
      .querySelector(sel)
      ?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  };

  return (
    <TeamPaletteProvider palette={teamPalette}>
      <PhotoKeysProvider keys={photoKeys}>
        <div className="pl-screen" ref={screenRef}>
          <div className="pl-head">
            <CapacityHeader
              grouping={members ? "members" : grouping}
              off={!board?.modeLabel}
              {...(board?.summary ? { summary: board.summary } : {})}
              onGuide={() => send({ type: "openGuide", anchor: "how-capacity-is-counted" })}
              changes={write.groups.length}
              logOpen={panel === "log"}
              logRef={logRef}
              onLog={() => setPanel((p) => (p === "log" ? undefined : "log"))}
              loading={loading || capacityBusy}
              onRefresh={() => {
                unfoldOverlap();
                send({ type: "refresh" });
              }}
              onGrouping={setGrouping}
              search={
                <>
                  <FindBox
                    value={finding.find.typed}
                    onChange={finding.find.setText}
                    onClear={finding.find.clear}
                    onEscape={finding.find.escape}
                    onNext={finding.next}
                    onPrevious={finding.previous}
                    inputRef={finding.find.inputRef}
                    result={finding.result}
                    disabled={!board}
                  />
                  <BoardFilter
                    ref={filterRef}
                    properties={filters.properties}
                    filters={finding.find.state.filters}
                    values={filters.values}
                    onChange={finding.find.setFilter}
                    onClear={finding.find.clearFilter}
                    lead={filters.lead}
                    view={filters.view}
                    onViewChange={filters.setView}
                    disabled={!board || filters.properties.length === 0}
                  />
                </>
              }
              density={density}
              onDensity={(next) => {
                setDensity(next);
                setSaved({ density: next });
              }}
              zoom={
                <BoardZoom
                  percent={zoom.percent}
                  atMin={zoom.atMin}
                  atMax={zoom.atMax}
                  keyName={ZOOM_KEY}
                  loading={loading && !plan}
                  onZoomOut={() => zoom.zoomBy("out")}
                  onZoomIn={() => zoom.zoomBy("in")}
                  onReset={zoom.reset}
                />
              }
              onSettings={() => {
                if (panel !== "settings") setSettingsRun((n) => n + 1);
                setPanel(panel === "settings" ? undefined : "settings");
              }}
              settingsOpen={panel === "settings"}
              onLegend={() => setPanel((p) => (p === "legend" ? undefined : "legend"))}
              legendOpen={panel === "legend"}
              legendRef={legendRef}
              settingsRef={settingsRef}
              lock={{ locked: write.locked }}
              onLock={(locked) => {
                // An edit that waits is written before the lock closes (Edge Cases).
                if (locked) shared.flush();
                write.setLocked(locked);
              }}
            />
            {plan?.overlaps?.length ? (
              <div className="pl-notice">
                <SprintOverlapNotice
                  overlaps={plan.overlaps}
                  folded={overlapFolded}
                  onToggle={toggleOverlap}
                />
              </div>
            ) : null}
            {!members && (
              <div className="pl-chips">
                {board && (
                  <FilterChips
                    properties={filters.properties}
                    filters={finding.find.state.filters}
                    values={filters.values}
                    onOpen={filters.setView}
                    onRemove={finding.find.clearFilter}
                    onClearAll={finding.find.clearFilters}
                    filterButton={filterRef}
                  />
                )}
              </div>
            )}
            <PopoverPanel
              open={panel === "legend" && members && !!shared.model}
              onOpenChange={() => setPanel(undefined)}
              anchor={legendRef}
              label="Legend"
              size="legend"
              align="end"
            >
              {shared.model && <SharedCapacityLegend model={shared.model} />}
            </PopoverPanel>
            {settingsRun > 0 && (
              <CapacitySettingsPopover
                key={settingsRun}
                open={panel === "settings"}
                anchor={settingsRef}
                capacity={capacity}
                {...(plan?.levels.requirement.name
                  ? { requirementPlural: plan.levels.requirement.name }
                  : {})}
                onClose={() => setPanel(undefined)}
              />
            )}
          </div>
          <div
            ref={areaRef}
            className="pl-capacity-board"
            tabIndex={0}
            aria-label="Capacity planner board"
          >
            {members && shared.state === "reading" ? (
              // The same skeleton as By team and By person while the capacities are read.
              <PeopleBoard columns={[]} groups={[]} labels={PEOPLE_LABELS} loading />
            ) : members ? (
              <SharedCapacity
                state={shared.state}
                {...(shared.model ? { model: shared.model } : {})}
                {...(error ? { error } : {})}
                corner={membersCorner}
                density={density}
                bars={shared.bars}
                pxPerDay={pxPerDay}
                now={now}
                readOnly={write.locked}
                writeStates={shared.writeStates}
                onRetryWrite={shared.retryWrite}
                onRetry={shared.retry}
                onLeave={shared.leave}
                onJoin={shared.join}
                // T023, T024: days off are edited on the person's row; nothing is written before Apply.
                onChangeDaysOff={shared.changeDaysOff}
                onCopyDaysOff={shared.copyDaysOff}
                {...(calendar.me === undefined ? {} : { me: calendar.me })}
                calendar={calendar.data}
                calendarListOpen={calendar.listOpen}
                onCalendarListOpen={calendar.setListOpen}
                onCompareCalendar={calendar.onCompare}
                onRemoveDaysOff={shared.removeDaysOff}
                onToggleDaysOff={shared.toggleDaysOff}
                onOpenMembers={onOpenMembers}
                labelWidth={pinnedW}
                onLabelWidth={(labelWidth) => setSaved({ labelWidth })}
              />
            ) : board ? (
              <PeopleBoard
                columns={[]}
                cadences={board.cadences}
                pxPerDay={pxPerDay}
                dates={board.axisDates}
                now={now}
                density={density}
                corner={
                  <BoardCorner
                    canFold={nextFold !== undefined}
                    canUnfold={nextUnfold !== undefined}
                    canToday={canToday}
                    onFold={() => nextFold && applyStep(nextFold, "fold")}
                    onUnfold={() => nextUnfold && applyStep(nextUnfold, "unfold")}
                    onToday={scrollToToday}
                  />
                }
                groups={board.groups}
                teamColumn={board.teamColumn}
                folds={finding.folds}
                onToggleFold={finding.toggleFold}
                find={finding.board}
                frameRef={finding.frame}
                labelWidth={pinnedW}
                onLabelWidth={(labelWidth) => setSaved({ labelWidth })}
                labels={PEOPLE_LABELS}
                scroller={scroller}
                {...(board.note ? { note: board.note } : {})}
                loading={loading && !plan}
                overText={overText}
                openRows={finding.openRows}
                onToggleRow={finding.toggleRow}
                onOpen={openItem}
                {...(idle || dragLocked ? { onDragStart: drag.onDragStart } : {})}
                dragLocked={dragLocked}
                {...(drag.dragging ? { dragging: drag.dragging } : {})}
                pending={pending}
                moved={moved > 0}
                {...(editingPlan && pbiMode ? { onEstimate: setEditing } : {})}
                renderEstimate={renderEstimate}
              />
            ) : error ? (
              <div className="pl-state">
                <ViewState kind="error" title="The release could not be loaded" />
              </div>
            ) : (
              <PeopleBoard columns={[]} groups={[]} labels={PEOPLE_LABELS} loading />
            )}
          </div>
          <HoverCardHost
            area={area}
            render={(target: HoverTarget) => {
              const tip = target.key ? board?.capacityTips.get(target.key)?.() : undefined;
              return tip ? renderCapacityCard(tip) : undefined;
            }}
          />
          {drag.ghost && (
            <div
              ref={drag.ghost.ref}
              style={{ position: "fixed", left: 0, top: 0, zIndex: 60, pointerEvents: "none" }}
            >
              <DragGhost
                ghost={{ left: 0, top: 0, width: drag.ghost.width, title: drag.ghost.title }}
              />
            </div>
          )}
          {error && board && !(members && shared.state === "error") && (
            <div className="pl-capacity-error" role="alert">
              {error}
            </div>
          )}
          <PlannerNotes write={write} hint={hint} />
          <CapacityFooter
            progress={progress}
            busy={
              loading ||
              capacityBusy ||
              shared.writing ||
              write.progress !== undefined ||
              (marked.size > 0 && !write.dialog)
            }
            upToDate={hasModel && !loading && !capacityBusy}
            warnings={warnings}
            notes={notes}
            {...(shared.writeError !== undefined
              ? { error: shared.writeError, onRetry: shared.retryWrite }
              : {})}
            unsaved={shared.unsaved}
            calendarDays={calendar.days}
            onShowCalendarDays={() => {
              setGrouping("members");
              calendar.setListOpen(true);
            }}
            {...(calendar.unread ? { calendarUnread: calendar.unread } : {})}
            onRetryCalendar={calendar.retry}
            onReconnectCalendar={calendar.connect}
            onShowUnsaved={showUnsaved}
            line={<EditingLine minutes={write.minutesLeft} />}
            editing={!write.locked}
          />
          <ChangeLogPanel
            // Its button is drawn once there is a group: "showChanges" can come before that.
            open={panel === "log" && write.groups.length > 0}
            anchor={logRef}
            subtitle={`${String(write.groups.length)} ${write.groups.length === 1 ? "change" : "changes"}`}
            groups={write.groups}
            locked={write.locked}
            busy={write.progress !== undefined}
            onUndo={write.undo}
            // Undo opens the move dialog: using it is not an outside press of the popover.
            onClose={() => {
              if (!write.dialog) setPanel(undefined);
            }}
          />
          {write.dialog && (
            <MoveDialog
              title={write.dialog.title}
              lines={write.dialog.lines}
              dontAsk={false}
              onConfirm={write.confirm}
              onCancel={write.cancel}
            />
          )}
        </div>
      </PhotoKeysProvider>
    </TeamPaletteProvider>
  );
}
