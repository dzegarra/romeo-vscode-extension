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
import { dayOfDate, type Day } from "../../core/planner/dates.ts";
import { LABEL_W, PERSON_LABEL_W, TEAM_COL_W } from "../../core/planner/geometry.ts";
import { todayLeft } from "../../core/planner/scrollToday.ts";
import { SHARED_PX_PER_WEEK } from "../components/SharedCapacity/SharedCapacity.tsx";
import { PEOPLE_PX_PER_WEEK } from "../components/PeopleBoard/PeopleBoard.tsx";
import {
  CapacityFooter,
  CapacityHeader,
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
import { TeamPaletteProvider } from "../teamPalette.tsx";
import { createPageStore } from "../pageStore.ts";
import { renderCapacityCard } from "./capacityCard.tsx";
import { buildCapacityBoard, PEOPLE_LABELS, type CapacityBoardModel } from "./capacityBoard.ts";
import { keepBoard } from "./stableModel.ts";
import { CapacitySettingsDialog } from "./CapacitySettingsDialog.tsx";
import { useCapacityDrag } from "./useCapacityDrag.ts";
import { attachPan } from "./usePlannerScroll.ts";
import { capacityUi, useCapacityUi } from "./capacityUiStore.ts";
import { useSharedCapacity } from "./useSharedCapacity.ts";
import { outsideTip } from "./releaseOutside.ts";
import { useOverlapFold } from "./overlapFold.ts";
import type { SprintOverlap } from "../../core/planner/cadences.ts";

const NO_OVERLAPS: readonly SprintOverlap[] = [];
import { usePlannerWrite } from "./usePlannerWrite.ts";

const REVEAL_UNASSIGNED = { unassigned: true } as const;
const NO_REVEAL = {} as const;
const toggleUnassigned = (): void => capacityUi.getState().toggleUnassigned();
const openCapacityPage = (team: string, sprint: string): void =>
  send({ type: "openCapacityPage", team, sprint });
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

interface Saved {
  open?: string[];
  /** The Members capacity view (045) is the one shown. */
  members?: boolean;
  /** The width of the people column of Members capacity (T025). */
  labelWidth?: number;
  /** The width of the label column of By person (its own, apart from Members capacity's). */
  personLabelWidth?: number;
  /** The scroll position of each view; they share one scroller with different scales (051/FR-007, FR-008). */
  left?: { board?: number; members?: number };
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
  const unassignedOpen = useCapacityUi((s) => s.unassignedOpen);
  const revealed = useMemo(
    () => (unassignedOpen ? REVEAL_UNASSIGNED : NO_REVEAL),
    [unassignedOpen],
  );
  // The third value of the view switch (045): the Members capacity view; By team and By person are the host's `grouping`.
  const [members, setMembers] = useState(saved.members === true);
  // The popover under the header, as the Sprint timeline's and the Release planner's: the settings (view options) or,
  // in Members capacity, the legend.
  const [panel, setPanel] = useState<"settings" | "legend" | undefined>();
  const popRef = useRef<HTMLDivElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  // The popover ends above the bottom of the page and scrolls inside: a definite bound.
  const [popMax, setPopMax] = useState<number | undefined>();
  // The Changes panel (035/FR-014): the planner's change log of the release.
  const [logOpen, setLogOpen] = useState(false);
  // The capacity read runs (the host says so); the footer and Refresh show it.
  const [capacityBusy, setCapacityBusy] = useState(false);
  const today = fixedToday ?? dayOfDate(new Date());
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
      [onHost, onShared, page],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
    send({ type: "capacityNeeded", visible: true });
  }, []);

  useLayoutEffect(() => {
    const pop = popRef.current;
    const screen = screenRef.current;
    if (!panel || !pop || !screen) return setPopMax(undefined);
    const room = screen.getBoundingClientRect().bottom - pop.getBoundingClientRect().top;
    setPopMax(Math.max(120, room - 16));
  }, [panel, capacity, members, shared.model]);
  // Escape and a click outside close the popover.
  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanel(undefined);
    };
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest(".pl-pop, .pl-head [role='toolbar']")) setPanel(undefined);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [panel]);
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
    if (value !== "members") send({ type: "setOptions", options: [{ name: "grouping", value }] });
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
  const lastBoard = useRef<CapacityBoardModel | undefined>(undefined);
  const board = useMemo(() => {
    if (!plan) return undefined;
    const built = buildCapacityBoard({
      plan,
      ...(capacity ? { capacity } : {}),
      grouping,
      today,
      onToggleUnassigned: toggleUnassigned,
      onOpenCapacityPage: openCapacityPage,
      membership,
      onJoin,
    });
    // A group, lane, cell or card that did not change keeps its object (056/D5).
    lastBoard.current = keepBoard(lastBoard.current, built);
    return lastBoard.current;
  }, [plan, capacity, grouping, today, membership, onJoin]);
  // Scroll (051/FR-007, FR-008): the first time each view is shown it opens on today; afterwards on its saved position.
  const view = members ? "members" : "board";
  const left = useRef<{ board?: number; members?: number }>({ ...saved.left });
  const placed = useRef({ board: false, members: false });
  const sharedFrom = shared.model?.from;
  const viewReady = members ? sharedFrom !== undefined : board !== undefined;
  const memberLabelW = saved.labelWidth ?? LABEL_W;
  const boardLabelW = board?.teamColumn
    ? LABEL_W + TEAM_COL_W
    : (saved.personLabelWidth ?? PERSON_LABEL_W);
  const boardDates = board?.axisDates;
  useEffect(() => {
    const el = scroller;
    if (!el || !viewReady) return;
    const keep = left.current[view];
    if (keep !== undefined) el.scrollLeft = keep;
    else if (!placed.current[view]) {
      const at = members
        ? todayLeft({
            today,
            from: sharedFrom ?? today,
            to: shared.model?.to ?? today,
            pxPerWeek: SHARED_PX_PER_WEEK,
            labelW: memberLabelW,
            viewW: el.clientWidth,
          })
        : todayLeft({
            today,
            from: boardDates?.start ?? today,
            to: boardDates?.end ?? today,
            pxPerWeek: PEOPLE_PX_PER_WEEK,
            labelW: boardLabelW,
            viewW: el.clientWidth,
          });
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
  const drag = useCapacityDrag({
    enabled: idle,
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
  const laneKeys = board?.laneKeys;
  const foldAllRows = useCallback(
    (mode: "unfold" | "fold"): void =>
      capacityUi.getState().setRows(mode === "unfold" ? (laneKeys ?? []) : []),
    [laneKeys],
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
    const sel =
      parts.length === 3
        ? `[data-bar][data-person="${CSS.escape(person ?? "")}"][data-team="${CSS.escape(team ?? "")}"][data-sprint="${CSS.escape(sprint ?? "")}"]`
        : `[data-person="${CSS.escape(person ?? "")}"]`;
    area.current
      .querySelector(sel)
      ?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  };

  return (
    <TeamPaletteProvider palette={teamPalette}>
      <div className="pl-screen" ref={screenRef}>
        <div className="pl-head">
          <CapacityHeader
            grouping={members ? "members" : grouping}
            off={!board?.modeLabel}
            {...(board?.summary ? { summary: board.summary } : {})}
            onGuide={() => send({ type: "openGuide", anchor: "how-capacity-is-counted" })}
            changes={write.groups.length}
            logOpen={logOpen}
            onLog={() => setLogOpen((o) => !o)}
            loading={loading || capacityBusy}
            onRefresh={() => {
              unfoldOverlap();
              send({ type: "refresh" });
            }}
            onGrouping={setGrouping}
            onSettings={() => setPanel((p) => (p === "settings" ? undefined : "settings"))}
            settingsOpen={panel === "settings"}
            onLegend={() => setPanel((p) => (p === "legend" ? undefined : "legend"))}
            legendOpen={panel === "legend"}
            lock={{
              locked: write.locked,
              ...(write.minutesLeft === undefined ? {} : { minutesLeft: write.minutesLeft }),
            }}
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
          {panel === "legend" && members && shared.model && (
            <div
              ref={popRef}
              className="pl-pop pl-pop-legend"
              tabIndex={-1}
              style={popMax ? { maxHeight: popMax } : undefined}
            >
              <SharedCapacityLegend model={shared.model} />
            </div>
          )}
          {panel === "settings" && (
            <div
              ref={popRef}
              className="pl-pop pl-pop-settings"
              tabIndex={-1}
              style={popMax ? { maxHeight: popMax } : undefined}
            >
              <CapacitySettingsDialog
                popover
                capacity={capacity}
                {...(plan?.levels.requirement.name
                  ? { requirementPlural: plan.levels.requirement.name }
                  : {})}
                onClose={() => setPanel(undefined)}
              />
            </div>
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
              bars={shared.bars}
              readOnly={write.locked}
              writeStates={shared.writeStates}
              onRetryWrite={shared.retryWrite}
              onRetry={shared.retry}
              onLeave={shared.leave}
              onJoin={shared.join}
              // T023, T024: days off are edited on the person's row; nothing is written before Apply.
              onChangeDaysOff={shared.changeDaysOff}
              onCopyDaysOff={shared.copyDaysOff}
              onRemoveDaysOff={shared.removeDaysOff}
              onToggleDaysOff={shared.toggleDaysOff}
              onOpenMembers={onOpenMembers}
              {...(saved.labelWidth ? { labelWidth: saved.labelWidth } : {})}
              onLabelWidth={(labelWidth) => setSaved({ labelWidth })}
            />
          ) : board ? (
            <PeopleBoard
              columns={[]}
              axisRows={board.axisRows}
              dates={board.axisDates}
              axisLabel={board.axisLabel}
              groups={board.groups}
              teamColumn={board.teamColumn}
              folds={folds}
              onToggleFold={toggleFold}
              {...(board.teamColumn
                ? {}
                : {
                    labelWidth: saved.personLabelWidth ?? PERSON_LABEL_W,
                    onLabelWidth: (personLabelWidth: number) => setSaved({ personLabelWidth }),
                  })}
              labels={PEOPLE_LABELS}
              scroller={scroller}
              {...(board.note ? { note: board.note } : {})}
              loading={loading && !plan}
              overText={overText}
              openRows={openRows}
              revealed={revealed}
              onToggleRow={toggleRow}
              onFoldAll={foldAllRows}
              onOpen={openItem}
              {...(idle ? { onDragStart: drag.onDragStart } : {})}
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
          onShowUnsaved={showUnsaved}
        />
        {logOpen && (
          <div className="pl-log">
            <ChangeLogPanel
              subtitle={`${String(write.groups.length)} ${write.groups.length === 1 ? "change" : "changes"}`}
              groups={write.groups}
              locked={write.locked}
              busy={write.progress !== undefined}
              onUndo={write.undo}
              onClose={() => setLogOpen(false)}
            />
          </div>
        )}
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
    </TeamPaletteProvider>
  );
}
