import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { nowPosition } from "../../core/board/timeScale.ts";
import { zoomKeyName } from "../../core/timeline/zoom.ts";
import { levelToFold, levelToUnfold, type FoldStep } from "../../core/planner/foldLevels.ts";
import { dayOfDate, type Day } from "../../core/planner/dates.ts";
import {
  DEFAULT_PX_PER_WEEK,
  DEFAULT_STEP,
  LABEL_W,
  ZOOM_STEPS,
  boardX,
  boxInView,
  clampStep,
  pxPerWeekOf,
  scrollToDay,
  visibleDays,
} from "../../core/planner/geometry.ts";
import type {
  PlanOptionValues,
  PlannerHostMessage,
  PlannerModel,
  PlannerMessage,
  PlannerOption,
  SyncRow,
} from "../plannerProtocol.ts";
import {
  ArrowLayer,
  BoardCorner,
  BoardZoom,
  Button,
  FilterBar,
  PopoverPanel,
  ChangeLogPanel,
  DragGhost,
  HoverCardHost,
  LinkCardPopover,
  pointAnchor,
  LinkDragLayer,
  MoveDialog,
  PlannerHeader,
  PlannerLegend,
  PlannerOptions,
  PlannerSkeleton,
  ReleaseStrip,
  SyncDates,
  EditingLine,
  SprintOverlapNotice,
  SyncDialog,
  TeamsBoard,
  TimelineFooter,
  ViewState,
  axisHeight,
  type HoverTarget,
  type LinkEndInfo,
} from "../components/index.ts";
import type { Box } from "../../core/planner/routes.ts";
import { useOverlapFold } from "./overlapFold.ts";
import type { SprintOverlap } from "../../core/planner/cadences.ts";

const NO_OVERLAPS: readonly SprintOverlap[] = [];
import type { KindOffer, LinkKind } from "../../core/planner/linkEdits.ts";
import type { DrawnArrow } from "../../core/planner/arrows.ts";
import { flashItem } from "../flash.ts";
import { WorkItemHoverCard } from "../components/Popover/WorkItemHover.tsx";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { TeamPaletteProvider } from "../teamPalette.tsx";
import { createPageStore, RenderCount } from "../pageStore.ts";
import { markLinkTargets, markPlannerCards, markReleaseCards } from "../contextMenu.ts";
import { boardArrows } from "./arrowScene.ts";
import { createSprintAction, creatingRanges } from "./sprintCells.tsx";
import { SprintDialog } from "../components/SprintDialog/SprintDialog.tsx";
import { SuggestionsPanel } from "../components/SuggestionsPanel/SuggestionsPanel.tsx";
import { SuggestionPins } from "../components/SuggestionPins/SuggestionPins.tsx";
import { PreviewLayer } from "../components/PreviewLayer/PreviewLayer.tsx";
import { ReleaseMoveDialog } from "../components/ReleaseMoveDialog/ReleaseMoveDialog.tsx";
import { SplitDialog } from "../components/SplitDialog/SplitDialog.tsx";
import { buildBoardModel, layoutBoard, plannerItem, type Board } from "./board.ts";
import { hoverChain, plainLines } from "../../core/planner/chain.ts";
import { cardToken, groupToken, itemToken } from "../../core/planner/find.ts";
import { teamColour, teamInitials } from "../../core/cards/teamInitials.ts";
import { useReleaseFind, useReleaseWalk, type FindSaved } from "./useReleaseFind.ts";
import { useReleaseFilters } from "./useReleaseFilters.tsx";
import { withOutsideMarks } from "./releaseOutside.ts";
import { IS_MAC, ScrollStore, useRenderWindow, usePlannerScroll } from "./usePlannerScroll.ts";
import { usePlannerAnchor } from "./usePlannerAnchor.ts";
import { anchorsInView } from "./anchor.ts";
import { usePlannerPicks } from "./usePlannerPicks.ts";
import { DragStore, useDragValue, usePlannerDrag } from "./usePlannerDrag.ts";
import { LinkStore, useLinkDragState, usePlannerLinkDrag } from "./usePlannerLinkDrag.ts";
import { usePlannerWrite } from "./usePlannerWrite.ts";
import { useSuggestions } from "./useSuggestions.ts";
import { editedIds, useSuggestionBoard } from "./useSuggestionBoard.ts";
import type { SuggestionList } from "../../core/planner/suggestions/types.ts";
import { PlannerNotes, useLockedHint } from "./PlannerNotes.tsx";
import { AvatarProvider, useAvatarStore } from "../avatars.tsx";
import { CapacityPlanner } from "./CapacityPlanner.tsx";

const send = (m: PlannerMessage): void => vsCodeApi().postMessage(m);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthDay = (day: Day): string => {
  const d = new Date(day * 86_400_000);
  return `${MONTHS[d.getUTCMonth()] ?? ""} ${String(d.getUTCDate())}`;
};

const CATEGORY_TEXT = {
  Proposed: "Not started",
  InProgress: "In progress",
  Completed: "Finished",
  Unknown: "",
} as const;

/** What the host last posted for the plan. */
interface SyncState {
  features: number;
  epics: number;
  items: readonly SyncRow[];
}

type PlanMessage = PlannerModel;

/** What the page keeps across a hidden tab (`vscode.setState`): the zoom, the folds and where it was scrolled. */
interface Saved extends FindSaved {
  step: number;
  density: "compact" | "comfortable";
  open?: number[];
  groupsOpen?: number[];
  unfolded?: string[];
  foldedLanes?: string[];
  /** The Suggestions sidebar is open. */
  suggestions?: boolean;
  /** The scroll of the release it was taken in. */
  scroll?: { release: string; left: number; top: number };
}

/** A plan that comes this soon after a write ended is the one after the move: its boxes slide (ms). */
const MOVE_WAIT_MS = 30_000;
/** How long the boxes slide, with a margin (ms): `useMoveMotion`'s 280 ms. */
const MOVE_MS = 400;
/** The scroll is kept once it rests this long (ms). */
const SCROLL_SAVE_MS = 300;
/** How long a fold keeps the boxes sliding and the arrows hidden (the slide of `useMoveMotion` and a little more). */
const FOLD_MS = 350;

/** Before the host's first list: nothing found yet, still reading. */
const NO_LIST: SuggestionList = {
  items: [],
  stats: { applied: 0, notNow: 0, wrong: 0 },
  reading: true,
  unread: [],
};

const DEFAULT_OPTIONS: PlanOptionValues = {
  colourByEpic: true,
  hideTitlePrefixes: false,
  refreshOnReturn: true,
  genericLinks: false,
  filterArrows: "resting",
};

/** The theme is light when VS Code says so on the body (the palette then shows its darker hues). */
function useLight(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const observer = new MutationObserver(notify);
      observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      return () => observer.disconnect();
    },
    () => document.body.classList.contains("vscode-light"),
  );
}

/** The days on screen as whole days, so the strip renders again only when they change. */
function useVisibleDays(
  store: ScrollStore,
  board: Board,
  pxPerWeek: number,
): { from: Day; to: Day } {
  const key = useSyncExternalStore(store.subscribe, () => {
    const v = visibleDays(store.box, board.start, pxPerWeek);
    return `${String(Math.round(v.from))},${String(Math.round(v.to))}`;
  });
  const [from = 0, to = 0] = key.split(",").map(Number);
  return { from, to };
}

/** The card in the hand: it follows every move of the pointer, apart from the board. */
function DragFloat({ store }: { store: DragStore }) {
  const ghost = useDragValue(store, (s) => s.ghost);
  if (!ghost) return null;
  return (
    <div className="pl-float">
      <DragGhost ghost={ghost} view={ghost.view} />
    </div>
  );
}

/** The line of a new link being dragged: it follows every move of the pointer, apart from the board. */
function LinkLine({ store }: { store: LinkStore }) {
  return <LinkDragLayer drag={useLinkDragState(store)} />;
}

/** The link card open (034): the pair, the kinds the host offered and where the target card is (viewport pixels). */
interface OpenLink {
  from: number;
  to: number;
  offers: readonly KindOffer[];
  /** Where it was dropped (viewport pixels): the anchor when the target card is gone. */
  at: { x: number; y: number };
}

export interface AppProps {
  /** The local day, for tests and stories (a fixed "today"). */
  today?: Day;
  /** The page of this bundle; by default the one the shell booted (`data-view` of the root). */
  view?: "release" | "capacity";
}

/** The shell boots the Capacity planner with `data-view="capacity"` on the root (035). */
const bootView = (): "release" | "capacity" =>
  document.getElementById("root")?.dataset["view"] === "capacity" ? "capacity" : "release";

/** The one page bundle serves both panels: the Release planner, and the Capacity planner when booted so. */
export function App({ today, view = bootView() }: AppProps) {
  const avatars = useAvatarStore();
  // The avatar channel's messages (photos) reach the store; the pages' own handlers ignore them.
  useHostMessages(useCallback((data: unknown) => void avatars.receive(data), [avatars]));
  return (
    <AvatarProvider store={avatars}>
      {view === "capacity" ? (
        <RenderCount id="CapacityPlannerView">
          <CapacityPlanner {...(today === undefined ? {} : { today })} />
        </RenderCount>
      ) : (
        <RenderCount id="PlannerView">
          <ReleasePlanner {...(today === undefined ? {} : { today })} />
        </RenderCount>
      )}
    </AvatarProvider>
  );
}

function ReleasePlanner({ today: fixedToday }: { today?: Day }) {
  const [page] = useState(() => createPageStore<PlanMessage>((m) => vsCodeApi().postMessage(m)));
  const message = page.usePage((m) => m);
  /** The reader's own option shows at once; the host's next plan has the kept value. */
  const setMessage = useCallback(
    (change: (cur: PlanMessage | undefined) => PlanMessage | undefined): void =>
      page.store.setState((s) => ({ model: change(s.model) })),
    [page],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [panel, setPanel] = useState<"legend" | "options" | "log" | undefined>();
  const legendRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLButtonElement>(null);
  const [capacity, setCapacity] = useState<
    Extract<PlannerHostMessage, { type: "capacity" }> | undefined
  >();
  const [saved, setSaved] = useVsCodeState<Saved>({ step: DEFAULT_STEP, density: "compact" });
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(saved.open));
  const [groupsOpen, setGroupsOpen] = useState<ReadonlySet<number>>(
    () => new Set(saved.groupsOpen),
  );
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set(saved.unfolded));
  const [foldedLanes, setFoldedLanes] = useState<ReadonlySet<string>>(
    () => new Set(saved.foldedLanes),
  );
  useEffect(() => {
    setSaved({
      open: [...open],
      groupsOpen: [...groupsOpen],
      unfolded: [...unfolded],
      foldedLanes: [...foldedLanes],
    });
  }, [open, groupsOpen, unfolded, foldedLanes, setSaved]);
  // The tab comes back where it was left: the scroll of the first page of this release (read once).
  const [restore] = useState(saved.scroll);
  // After a move the plans that follow slide their boxes into place (`moved`, for a moment after each). The reload
  // posts the old plan first (with `loading`): the wait ends only with a plan posted once the load is over.
  const [moved, setMoved] = useState(0);
  const moveUntil = useRef(0);
  const loadingNow = useRef(true);
  // The cards of a write keep their pending mark until the reloaded plan shows them in place: the host clears
  // `pending` per item as each is written and before the reload, which would leave them still in their old place.
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set());
  const [density, setDensity] = useState<"compact" | "comfortable">(saved.density);
  const light = useLight();
  const today = fixedToday ?? dayOfDate(new Date());
  // The line follows the working hours; a fixed day (tests, stories) has it in the middle of the day.
  const now =
    fixedToday === undefined ? nowPosition(new Date(), message?.workingHours) : fixedToday + 0.5;

  const step = clampStep(saved.step);
  const pxPerWeek = pxPerWeekOf(step);
  const area = useRef<HTMLDivElement>(null);
  const store = useMemo(() => new ScrollStore(), []);

  // Sync dates (033 FR-004): the mismatches the host sent, the dialog, the write and how it ended.
  const [sync, setSync] = useState<SyncState>({ features: 0, epics: 0, items: [] });
  const [syncDialog, setSyncDialog] = useState(false);
  const [syncChanged, setSyncChanged] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [stopped, setStopped] = useState<{ done: number; total: number } | undefined>();
  const write = usePlannerWrite(send);
  // What the last drop was about, for the dialog it may open (040/FR-015).
  const [moving, setMoving] = useState<string>();
  // What the message handler needs at once, before the next draw (059/FR-007, FR-010).
  const locked = useRef(true);
  const lastProgress = useRef<{ done: number; total: number } | undefined>(undefined);
  const cancelled = useRef(false);
  const onWriteMessage = write.onHost;
  const doneCreating = write.doneCreating;
  const drag = useMemo(() => new DragStore(), []);
  // New links (034): the line in the hand, the card the host answered with and the write that follows its choice.
  const linkStore = useMemo(() => new LinkStore(), []);
  const [link, setLink] = useState<OpenLink | undefined>();
  const [linkWriting, setLinkWriting] = useState(false);
  const linkAt = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  // "Show in Release planner" (042/FR-014): kept until the board holds the item. A new object at each message, so
  // the same item asked again is shown again.
  const [asked, setAsked] = useState<{ id: number; chain: boolean }>();

  // Suggestions (043): the sidebar beside the board, and what it shows on the board.
  const sug = useSuggestions({
    plan: message?.plan,
    initialOpen: saved.suggestions === true,
    onOpenChange: useCallback((isOpen: boolean) => setSaved({ suggestions: isOpen }), [setSaved]),
    post: send,
  });
  const { onHost: onSuggestionMessage, setOpen: setSuggestionsOpen } = sug;

  useHostMessages(
    useCallback(
      (data: unknown) => {
        if ((data as { type?: unknown } | null)?.type === "model") {
          // Before the store takes the plan, and drawn at once: the slide needs `moved` set when the plan draws.
          if (Date.now() < moveUntil.current) {
            if (!loadingNow.current) {
              moveUntil.current = 0;
              setHeld(new Set());
            }
            flushSync(() => setMoved((n) => n + 1));
          }
          setError(undefined);
          // The first plan after a creation ended: the sprints it made are real now.
          if (!loadingNow.current && lastProgress.current === undefined) doneCreating();
        }
        if (page.receive(data)) return;
        const m = data as PlannerHostMessage | undefined;
        if (m?.type === "lockState") {
          locked.current = m.locked;
          // A lock closes the sync dialog, so it does not come back at the next unlock.
          if (m.locked) {
            setSyncDialog(false);
            setSyncChanged(false);
          }
        } else if (m?.type === "writeProgress") {
          lastProgress.current = { done: m.done, total: m.total };
          // The last item was written after Cancel: nothing was left out.
          if (m.done === m.total) {
            cancelled.current = false;
            setStopped(undefined);
          }
        } else if (m?.type === "pending" && m.ids.length === 0) {
          // The write is over: a cancelled sync says how far it really got.
          if (cancelled.current) setStopped(lastProgress.current);
          lastProgress.current = undefined;
        }
        if (m) onSuggestionMessage(m, lastProgress.current !== undefined);
        if (m && onWriteMessage(m)) return;
        switch (m?.type) {
          case "focus":
            setAsked({ id: m.id, chain: m.chain });
            break;
          case "showChanges":
            // Changes and the Suggestions take turns (043/FR-011).
            setSuggestionsOpen(false);
            setPanel("log");
            break;
          case "capacity":
            setCapacity(m);
            break;
          case "loading":
            loadingNow.current = m.loading;
            setLoading(m.loading);
            break;
          case "dateMismatches":
            setSync({ features: m.features, epics: m.epics, items: m.items });
            setSyncChanged(m.changed === true);
            // Planned again on confirm and not the list that was confirmed: ask again, on the new list.
            if (m.changed) {
              setSyncing(false);
              setSyncDialog(!locked.current);
            }
            break;
          case "linkOffers":
            setLinkWriting(false);
            setLink(
              m.offers
                ? {
                    from: m.from,
                    to: m.to,
                    offers: m.offers,
                    at: linkAt.current,
                  }
                : undefined,
            );
            break;
          case "error":
            setError(m.message);
            // The confirmed sync was refused before it wrote anything.
            if (!lastProgress.current) setSyncing(false);
            break;
          default:
            break;
        }
      },
      [onWriteMessage, doneCreating, page, onSuggestionMessage, setSuggestionsOpen],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
  }, []);

  const options = message?.options ?? DEFAULT_OPTIONS;
  // A previewed suggestion draws the plan as it would be; the search and the filters keep reading the same items.
  const realPlan = message?.plan;
  const preview = sug.open ? sug.answer?.preview : undefined;
  const plan = preview ?? realPlan;
  // The models stand apart from the places, so a fold or a search leaves the card objects as they were.
  const modelOf = useCallback(
    (of: NonNullable<PlanMessage["plan"]>) =>
      buildBoardModel({
        plan: of,
        options,
        epicColours: message?.epicColours ?? {},
        ...(message?.unread ? { unread: message.unread } : {}),
        light,
      }),
    [options, message?.epicColours, message?.unread, light],
  );
  const model = useMemo(() => (plan ? modelOf(plan) : undefined), [plan, modelOf]);
  const releaseKey = plan
    ? plan.release?.kind === "node"
      ? plan.release.path
      : plan.release
        ? `${String(plan.release.start)}..${String(plan.release.end)}`
        : ""
    : "";
  // Shift + click picks several cards; a click on a card, on the empty board or Esc lets them go (033 FR-009).
  const planIds = useMemo(() => new Set(model?.byId.keys() ?? []), [model]);
  const picks = usePlannerPicks(releaseKey, planIds);
  const clearPicks = picks.clear;
  // The search (042): what matches, and the folds with the layer it adds, which is never saved.
  const finding = useReleaseFind({
    model,
    items: plan?.items,
    types: plan?.types,
    typesWith: plan?.typesWith,
    addedFields: plan?.addedFields,
    releaseKey,
    saved,
    onSave: setSaved,
    folds: { open, groupsOpen, unfolded, foldedLanes },
    setOpen,
    setGroupsOpen,
    setUnfolded,
    setFoldedLanes,
    onEscape: clearPicks,
  });
  const folds = finding.folds;
  const filters = useReleaseFilters(finding, plan);
  const boardView = useMemo(
    () => ({
      open: folds.open,
      unfolded: folds.unfolded,
      groupsOpen: folds.groupsOpen,
      foldedLanes: folds.foldedLanes,
      density,
      pxPerWeek,
    }),
    [folds.open, folds.unfolded, folds.groupsOpen, folds.foldedLanes, density, pxPerWeek],
  );
  // While previewing, the board keeps the places that the items moved have in the plan as it is (043/FR-013).
  const suggestions = sug.list?.items ?? NO_LIST.items;
  const picked = sug.selected;
  const edit = suggestions.find((item) => item.key === picked?.key)?.options[picked?.option ?? 0]
    ?.edit;
  const realModel = useMemo(
    () => (preview && realPlan ? modelOf(realPlan) : undefined),
    [preview, realPlan, modelOf],
  );
  const heldPlaces = useMemo(
    () => (realModel && edit ? { model: realModel, ids: editedIds(edit) } : undefined),
    [realModel, edit],
  );
  const board = useMemo(
    () => (model ? layoutBoard(model, boardView, heldPlaces) : undefined),
    [model, boardView, heldPlaces],
  );

  // The Release page needs the capacity reads for the marks of work assigned outside (045/FR-019).
  useEffect(() => {
    send({ type: "capacityNeeded", visible: true });
  }, []);
  const cardItems = useMemo(
    () =>
      model
        ? withOutsideMarks(model.items, capacity, () => send({ type: "openCapacityPlanner" }))
        : undefined,
    [model, capacity],
  );

  // The write is over when its progress goes (the host sends `pending` with no ids).
  const writing = write.progress !== undefined;
  const waiting = write.pending.size > 0;
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (wasWaiting.current && !waiting) moveUntil.current = Date.now() + MOVE_WAIT_MS;
    wasWaiting.current = waiting;
  }, [waiting]);
  useEffect(() => {
    if (write.pending.size > 0) setHeld((h) => new Set([...h, ...write.pending]));
  }, [write.pending]);
  // No plan came after the write (the reload failed): the marks go anyway.
  useEffect(() => {
    if (waiting || held.size === 0) return undefined;
    const timer = window.setTimeout(() => setHeld(new Set()), MOVE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, held]);
  // No plan came after a creation: its cells go back anyway.
  useEffect(() => {
    if (writing || !write.creating) return undefined;
    const timer = window.setTimeout(doneCreating, MOVE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [writing, write.creating, doneCreating]);
  const pending = useMemo(
    () => (held.size === 0 ? write.pending : new Set([...held, ...write.pending])),
    [held, write.pending],
  );
  useEffect(() => {
    if (moved === 0) return undefined;
    const timer = window.setTimeout(() => setMoved(0), MOVE_MS);
    return () => window.clearTimeout(timer);
  }, [moved]);
  const wasWriting = useRef(false);
  useEffect(() => {
    if (wasWriting.current && !writing) setSyncing(false);
    wasWriting.current = writing;
  }, [writing]);
  // A sync that writes keeps its button until the write ends, locked or not (059/FR-007).
  const showSync =
    message?.dateFields === true && (!write.locked || (syncing && write.progress !== undefined));
  const idle = write.dialog === null && write.release === null && write.progress === undefined;
  const dragEnabled = !write.locked && idle;
  // A drag on a locked plan says so (059/FR-011); with a dialog or a write it stays silent.
  const dragLocked = write.locked && idle;
  const hint = useLockedHint(write.locked);
  // The right-click menu of the links (034): written on the arrows, lines and tags after each render (windowing adds some).
  useEffect(() => markLinkTargets(document.body, !write.locked));
  // Move to another release (041/FR-001): the menu context of the Feature and Epic cards.
  useEffect(() => markReleaseCards(document.body, !write.locked));
  // Assign to… (035/FR-015): the cards' menu context, only offered in PBI estimates while the plan is unlocked.
  useEffect(() =>
    markPlannerCards(document.body, {
      planEditing: !write.locked,
      pbiMode: capacity?.mode === "pbiEstimates",
      picked: picks.picked,
    }),
  );
  const dragging = useDragValue(drag, (s) => s.id);
  // A drag works on the plan as it is: it ends the preview.
  const { endPreview } = sug;
  useEffect(() => {
    if (dragging !== undefined) endPreview();
  }, [dragging, endPreview]);
  const linking = useSyncExternalStore(linkStore.subscribe, () => linkStore.state !== undefined);
  const linkEnabled = dragEnabled && !link && dragging === undefined;
  const startLink = usePlannerLinkDrag(linkStore, {
    area,
    enabled: linkEnabled,
    onLink: (from, to, at) => {
      linkAt.current = at;
      send({ type: "linkDrop", from, to });
    },
  });
  // The card hangs from the live target card (it can move or go), else from the drop point.
  const linkTo = link?.to;
  const linkPoint = link?.at;
  const linkAnchor = useCallback(
    () =>
      document.querySelector<HTMLElement>(`[data-card-id="${String(linkTo)}"]`) ??
      pointAnchor(linkPoint ?? { x: 0, y: 0 }),
    [linkTo, linkPoint],
  );
  const closeLink = useCallback((): void => {
    setLink(undefined);
    setLinkWriting(false);
    send({ type: "cancelLink" });
  }, []);
  // Locking the plan closes the open link card (nothing can be written).
  useEffect(() => {
    if (write.locked && link) closeLink();
  }, [write.locked, link, closeLink]);
  const draggingGroup = useDragValue(drag, (s) => s.group);
  const drop = useDragValue(drag, (s) => s.drop);
  const startDrag = usePlannerDrag(drag, {
    area,
    enabled: dragEnabled,
    locked: dragLocked,
    onLockedDrag: hint.show,
    itemOf: (id) => {
      const item = board?.byId.get(id);
      // A Feature card has no lane of its own: the card says which lane it is dragged in.
      return item && (item.level === "requirement" || item.level === "bug") && item.lane
        ? item
        : item?.level === "card"
          ? item
          : undefined;
    },
    sprintsOf: (lane) => board?.laneModels[lane]?.sprints ?? [],
    cadenceOf: (lane) => plan?.cadences.find((c) => c.teams.includes(lane))?.key,
    items: () => board?.byId.values() ?? [],
    releaseStart: board?.start ?? 0,
    pxPerWeek,
    picked: picks.picked,
    movable: (id) => {
      const item = board?.byId.get(id);
      return (item?.level === "requirement" || item?.level === "bug") && !!item.lane;
    },
    onDrop: (id, lane, day) => {
      setMoving(board?.byId.get(id)?.title);
      write.drop(id, lane, day);
    },
    onDropFeature: (featureId, lane, grabDay, day) => {
      setMoving(board?.byId.get(featureId)?.title);
      write.dropFeature(featureId, lane, grabDay, day);
    },
    onDropSeveral: (ids, day) => {
      setMoving(undefined);
      // Once they move together, they are no longer picked.
      clearPicks();
      write.dropSeveral(ids, day);
    },
    onDropOnFeature: (ids, featureId, lane) => {
      if (ids.length > 1) clearPicks();
      write.dropOnFeature(ids, featureId, lane);
    },
  });

  /** What the tooltips of the link card say about an id, from the plan (the parent as its data names it). */
  const linkEnds = (): Record<number, LinkEndInfo | undefined> => {
    const ends: Record<number, LinkEndInfo | undefined> = {};
    if (!board || !link) return ends;
    for (const id of [link.from, link.to]) {
      const item = board.byId.get(id);
      if (!item) continue;
      const parent = item.parentId === undefined ? undefined : board.byId.get(item.parentId);
      const sprint = item.iterationPath.split("\\").pop() ?? "";
      ends[id] = {
        type: board.types.get(item.type)?.name ?? item.type,
        title: item.title,
        ...(sprint ? { sprint } : {}),
        ...(item.lane ? { team: item.lane } : {}),
        ...(parent
          ? { parent: `${board.types.get(parent.type)?.name ?? parent.type}: ${parent.title}` }
          : {}),
      };
    }
    return ends;
  };

  const releaseStart = board?.start ?? 0;
  const ready = board !== undefined;
  const controls = usePlannerScroll(area, {
    store,
    releaseStart,
    pxPerWeek,
    step,
    today,
    releaseKey,
    ready,
    ...(restore ? { restore } : {}),
    setStep: (next) => setSaved({ step: next }),
    onBackgroundClick: () => {
      setPanel(undefined);
      clearPicks();
      finding.endFocus();
    },
  });
  const anchor = usePlannerAnchor(area, board?.layout);
  const hold = anchor.hold;
  // A fold, an unfold or a change of density slides the boxes to their new places for a moment (old PLANNER-68), so
  // the eye follows them; the arrows hide meanwhile.
  const [folding, setFolding] = useState(0);
  const animateFold = (): void => setFolding((n) => n + 1);
  useEffect(() => {
    if (folding === 0) return undefined;
    const timer = window.setTimeout(() => setFolding(0), FOLD_MS);
    return () => window.clearTimeout(timer);
  }, [folding]);
  // Before a change that resizes the whole board: the card nearest the middle of the view stays where it is.
  const holdView = (): void => {
    const el = area.current;
    if (!el || !board) return hold(undefined);
    hold(
      anchorsInView(board.layout, {
        left: el.scrollLeft + LABEL_W,
        right: el.scrollLeft + el.clientWidth,
        top: el.scrollTop,
        bottom: el.scrollTop + el.clientHeight - axisPx,
      }),
    );
  };
  finding.holdWith(holdView);
  // The arrows (032 T030): links read fresh with each plan, drawn from the layout's boxes of each lane's cadence.
  const arrows = useMemo(
    () => (board && plan ? boardArrows(board, plan, pxPerWeek, options.genericLinks) : undefined),
    [board, plan, pxPerWeek, options.genericLinks],
  );
  // The scroll is kept once it rests, for the tab's next page.
  useEffect(() => {
    if (!ready) return undefined;
    let timer: number | undefined;
    const unsubscribe = store.subscribe(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setSaved({ scroll: { release: releaseKey, left: store.box.left, top: store.box.top } });
      }, SCROLL_SAVE_MS);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [store, ready, releaseKey, setSaved]);
  const renderWin = useRenderWindow(store, releaseStart, pxPerWeek);
  const arrowClip = {
    x0: boardX(renderWin.d0, releaseStart, pxPerWeek),
    x1: boardX(renderWin.d1, releaseStart, pxPerWeek),
    y0: renderWin.y0,
    y1: renderWin.y1,
  };
  const axisPx = board ? axisHeight(plan?.cadences.length ?? 0, pxPerWeek) : 0;
  const arrowInView = (box: Box): boolean => {
    const el = area.current;
    return (
      !!el &&
      boxInView(box, {
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        width: el.clientWidth,
        height: el.clientHeight,
        axis: axisPx,
      })
    );
  };
  // A click on a tag: flash the other end, or scroll to its box when it is not drawn.
  const goTo = (box: Box, flash?: { to?: string }): void => {
    const id = Number(flash?.to?.split(":")[1]);
    if (Number.isFinite(id) && flashItem(id, area.current ?? document)) return;
    area.current?.scrollTo({
      left: Math.max(0, box.x - LABEL_W - 40),
      top: Math.max(0, box.y - 40),
      behavior: "smooth",
    });
  };
  // A click on an arrow into a closed Feature or a folded Epic opens what holds the item, and keeps the end on screen.
  const unfoldArrow = (unfold: NonNullable<DrawnArrow["unfold"]>): void => {
    const cards = new Set<number>();
    const groups = new Set<number>();
    for (const id of unfold.ids) {
      const card = board?.byId.get(id)?.parentId;
      if (card === undefined) continue;
      cards.add(card);
      const group = board?.layout.groupOfCard.get(card)?.group.id;
      if (group) groups.add(group);
    }
    const [kind, raw] = (unfold.anchor ?? "").split(":");
    hold(
      kind && raw
        ? `${kind === "feat" ? "card" : kind === "epic" ? "group" : kind}:${raw}`
        : undefined,
    );
    setOpen((s) => new Set([...s, ...cards]));
    setGroupsOpen((s) => new Set([...s, ...groups]));
  };
  const visible = useVisibleDays(store, board ?? ({ start: 0 } as Board), pxPerWeek);

  // The walk (042/FR-002): after the layout that opened what hid the match, from its box there. Scrolls only when it
  // is not all in view; the card may be drawn only once the scroll has moved the window.
  const flashing = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(flashing.current), []);
  const reveal = (target: Box & { token: string }): void => {
    if (!arrowInView(target)) goTo(target);
    const id = Number(target.token.split(":")[1]);
    window.clearTimeout(flashing.current);
    const flash = (tries: number): void => {
      if (flashItem(id, area.current ?? document, { scroll: false }) || tries === 0) return;
      flashing.current = window.setTimeout(() => flash(tries - 1), 50);
    };
    flash(30);
  };
  const walk = useReleaseWalk(finding, board, reveal);
  // The item asked for, once the board holds it (the message can come before the render of its release). The typed
  // text and the filters go first: they could narrow it away. After the walk's own effects, which drop a used start.
  useEffect(() => {
    if (!asked || !model?.byId.has(asked.id) || page.store.getState().model !== message) return;
    const { id, chain } = asked;
    setAsked(undefined);
    clearPicks();
    finding.find.clear();
    finding.startFocus({ id, chain });
    const isGroup = model.lanes.some((lane) =>
      lane.groups.some((group) => !group.placeholder && group.id === id),
    );
    animateFold();
    walk.startAt((chain ? itemToken : isGroup ? groupToken : cardToken)(id), true);
    // Once per message, with the render that has its board.
  }, [asked, model]);
  // A chain line goes to its item (042/FR-013): what hides it opens, then the walk's scroll and flash, from the box
  // of the layout that follows.
  const goingTo = useRef<number | undefined>(undefined);
  const [goes, setGoes] = useState(0);
  const goToLine = (id: number): void => {
    goingTo.current = id;
    animateFold();
    finding.openFor(id);
    setGoes((n) => n + 1);
  };
  useEffect(() => {
    const id = goingTo.current;
    if (id === undefined) return;
    goingTo.current = undefined;
    const rect = board?.layout.itemRects.get(id);
    if (rect) reveal({ ...rect, token: `item:${String(id)}` });
    // Once per click, after its layout: not when the board or `reveal` change later.
  }, [goes]);

  const toggle = <T,>(set: ReadonlySet<T>, value: T): Set<T> => {
    const next = new Set(set);
    if (!next.delete(value)) next.add(value);
    return next;
  };

  const setOption = (option: PlannerOption): void => {
    send({ type: "setOptions", options: [option] });
    // Shown at once; the host's next plan has the kept value.
    setMessage((m) => {
      if (!m) return m;
      const current = m.options ?? DEFAULT_OPTIONS;
      const next: PlanOptionValues =
        option.name === "levels"
          ? { ...current, levels: option.value }
          : { ...current, [option.name]: option.value };
      return { ...m, options: next };
    });
  };

  // Fold or unfold one level of what the board draws (a lane with a note has no fold).
  const toFold = board
    ? levelToFold(board.layout, (team) => !board.laneModels[team]?.state)
    : undefined;
  const toUnfold = board ? levelToUnfold(board.layout) : undefined;
  const applyFold = (change: FoldStep | undefined, open: boolean): void => {
    if (!change) return;
    holdView();
    animateFold();
    const apply = <T,>(set: ReadonlySet<T>, ids: readonly T[], add: boolean): Set<T> => {
      const next = new Set(set);
      for (const id of ids) {
        if (add) next.add(id);
        else next.delete(id);
      }
      return next;
    };
    // The lanes keep what is folded, the groups and cards what is open.
    if (change.level === "lanes") {
      if (open) setFoldedLanes((s) => apply(s, change.ids, false));
      else for (const team of change.ids) finding.foldLane(team);
    } else if (change.level === "groups") setGroupsOpen((s) => apply(s, change.ids, open));
    else setOpen((s) => apply(s, change.ids, open));
  };

  const centreOn = (day: Day): void => {
    const el = area.current;
    if (el && board)
      el.scrollTo({ left: scrollToDay(day, board.start, pxPerWeek, el.clientWidth) });
  };

  const levelsValue = {
    cardId:
      options.levels?.cardId ?? plan?.levels.card?.id ?? plan?.levels.portfolio.at(-1)?.id ?? "",
    groupId: options.levels ? options.levels.groupId : (plan?.levels.group?.id ?? null),
  };
  const label = message?.releaseLabel ?? "Release";
  const releasePath = plan?.release?.kind === "node" ? plan.release.path : undefined;

  // What a chain reads of each item; built once per plan, the chain only for the card under the pointer.
  const chainItems = useMemo(
    () => new Map((plan?.items ?? []).map((i) => [i.id, plannerItem(i)])),
    [plan?.items],
  );
  const chainFor = (id: number) => {
    if (!board) return undefined;
    const chain = hoverChain({
      items: chainItems,
      id,
      look: ({ id: lineId }) => {
        const item = board.byId.get(lineId);
        if (!item) return {};
        const type = board.types.get(item.type);
        const name = board.teams.length > 1 ? item.lane : undefined;
        return {
          ...(type ? { type } : {}),
          state: { name: CATEGORY_TEXT[item.category], category: item.category },
          ...(name
            ? { team: { name, initials: teamInitials(name), colour: teamColour(name) } }
            : {}),
        };
      },
    });
    return chain && { chain, plain: plainLines(chain, board.lanes) };
  };
  const render = (target: HoverTarget) => {
    const item = board?.byId.get(target.id);
    if (!item || !board) return undefined;
    const sprint = item.iterationPath.split("\\").pop() ?? "";
    // Only a PBI or a Bug has a chain; its lines go to the board (042/FR-012, FR-013).
    const linked = item.level === "requirement" || item.level === "bug";
    const chained = linked ? chainFor(item.id) : undefined;
    return {
      label: `Work item ${String(item.id)}`,
      ...(chained ? { wide: true } : {}),
      content: (
        <WorkItemHoverCard
          id={item.id}
          type={
            board.types.get(item.type) ?? { name: item.type, color: "var(--fg-muted)", icon: "" }
          }
          state={{
            name: CATEGORY_TEXT[item.category],
            category: item.category === "Unknown" ? "Unknown" : item.category,
          }}
          title={item.title}
          rows={[
            ...(sprint ? [{ k: "Sprint", v: sprint }] : []),
            ...(item.effort === undefined ? [] : [{ k: "Effort", v: `${String(item.effort)}d` }]),
          ]}
          {...(chained ?? {})}
          {...(linked
            ? { onLine: goToLine }
            : { onOpen: (id: number) => send({ type: "openItem", id }) })}
        />
      ),
    };
  };

  const axis = axisPx;
  const suggestionBoard = useSuggestionBoard({
    open: sug.open,
    items: suggestions,
    selected: picked,
    edit,
    answered: sug.answer !== undefined,
    previewing: sug.open && sug.answer?.signature !== undefined,
    board,
    plan,
    realPlan,
    realModel,
    view: boardView,
    pxPerWeek,
    area,
    axis: axisPx,
  });
  // Picking a suggestion ends the chain and the picks (FR-012), opens what hides its card and scrolls to it.
  const selectSuggestion = (key: string, option: number): void => {
    const found = suggestions.find((item) => item.key === key);
    if (!found || !sug.select(key, option)) return;
    clearPicks();
    finding.endFocus();
    const write = found.options[option]?.edit;
    const target = found.targetIds[0];
    const ids = [
      ...(write?.type === "move" || write?.type === "assign" ? [write.id] : []),
      ...found.targetIds,
    ];
    for (const id of new Set([...(target === undefined ? [] : [target]), ...ids.slice(0, 1)]))
      finding.openFor(id);
    // The part the items would go under is opened too, so their new places are seen.
    if (write?.type === "reparent") {
      finding.openFor(write.partId);
      setOpen((s) => new Set([...s, write.partId]));
    }
    suggestionBoard.reveal(ids);
  };
  const selectPin = (key: string): void => {
    // A card the chips leave out would be picked out of sight.
    const found = suggestions.find((item) => item.key === key);
    if (sug.only ? !sug.only.includes(key) : sug.kind && found?.kind !== sug.kind) sug.setKind();
    selectSuggestion(key, picked?.key === key ? picked.option : 0);
    if (found)
      window.requestAnimationFrame(() =>
        document
          .querySelector(`article[aria-label="Suggestion ${String(found.n)}"]`)
          ?.scrollIntoView({ block: "nearest" }),
      );
  };
  // The button on each projected sprint (040/FR-001): only while editing, and not while a card is
  // in the hand, when the cell is a drop target.
  const cellAction =
    write.locked || dragging !== undefined || draggingGroup
      ? undefined
      : createSprintAction(plan?.cadences ?? [], {
          ...(write.opening === undefined ? {} : { opening: write.opening }),
          onOpen: write.openSprints,
        });
  const creating = creatingRanges(plan?.cadences ?? [], write.creating);
  const [overlapFolded, toggleOverlap, unfoldOverlap] = useOverlapFold(
    plan?.overlaps ?? NO_OVERLAPS,
  );

  return (
    <TeamPaletteProvider palette={message?.teamPalette}>
      <div className="pl-screen">
        <div className="pl-head">
          <PlannerHeader
            release={label}
            {...(releasePath ? { releasePath } : {})}
            releases={[]}
            onChooseRelease={() => send({ type: "chooseRelease" })}
            loading={loading}
            lock={{ locked: write.locked }}
            onLock={write.setLocked}
            {...(showSync
              ? {
                  dates: (
                    <SyncDates
                      items={sync.items}
                      {...(syncing && write.progress
                        ? { progress: { done: write.progress.done, total: write.progress.total } }
                        : {})}
                      {...(stopped ? { stopped } : {})}
                      onSync={() => {
                        setStopped(undefined);
                        setSyncDialog(true);
                        send({ type: "syncDates" });
                      }}
                      onCancel={() => {
                        cancelled.current = true;
                        send({ type: "cancelSync" });
                      }}
                    />
                  ),
                }
              : {})}
            suggestions={{ count: suggestions.length, open: sug.open, disabled: !board }}
            onSuggestions={() => {
              if (!sug.open && panel === "log") setPanel(undefined);
              sug.setOpen(!sug.open);
            }}
            changes={write.groups.length}
            logOpen={panel === "log"}
            logRef={logRef}
            onLog={() => {
              if (panel !== "log") sug.setOpen(false);
              setPanel(panel === "log" ? undefined : "log");
            }}
            upToDate={message !== undefined && !loading}
            {...(error ? { error } : {})}
            onRefresh={() => {
              unfoldOverlap();
              send({ type: "refresh" });
            }}
            onCapacityPlanner={() => send({ type: "openCapacityPlanner" })}
            search={
              <FilterBar
                value={finding.find.typed}
                onChange={finding.find.setText}
                onClear={finding.find.clear}
                onEscape={() => {
                  // With no text left, Esc ends the chain: the picks go with it (042/FR-011).
                  if (!finding.find.typed) clearPicks();
                  finding.find.escape();
                }}
                onNext={walk.next}
                onPrevious={walk.previous}
                inputRef={finding.find.inputRef}
                result={walk.result}
                focus={finding.focus}
                disabled={!board || filters.properties.length === 0}
                properties={filters.properties}
                filters={finding.find.state.filters}
                values={filters.values}
                onFilterChange={finding.find.setFilter}
                onFilterClear={finding.find.clearFilter}
                more={filters.more}
                lead={filters.lead}
                examples={filters.examples}
                view={filters.view}
                onViewChange={filters.setView}
              />
            }
            density={density === "compact" ? "compact" : "normal"}
            onDensity={(value) => {
              const next = value === "compact" ? "compact" : "comfortable";
              holdView();
              animateFold();
              setDensity(next);
              setSaved({ density: next });
            }}
            zoom={
              <BoardZoom
                percent={(pxPerWeek / DEFAULT_PX_PER_WEEK) * 100}
                atMin={step === 0}
                atMax={step === ZOOM_STEPS.length - 1}
                keyName={zoomKeyName("ctrl", IS_MAC)}
                loading={loading && !board}
                onZoomOut={() => controls.zoomTo(step - 1)}
                onZoomIn={() => controls.zoomTo(step + 1)}
                onReset={() => controls.zoomTo(DEFAULT_STEP)}
              />
            }
            legend={
              <Button
                ref={legendRef}
                variant="icon"
                compact
                icon="info"
                label="Legend"
                expanded={panel === "legend"}
                onClick={() => setPanel(panel === "legend" ? undefined : "legend")}
              />
            }
            options={
              <Button
                ref={optionsRef}
                variant="icon"
                compact
                icon="sliders"
                label="View options"
                expanded={panel === "options"}
                onClick={() => setPanel(panel === "options" ? undefined : "options")}
              />
            }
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
          <PopoverPanel
            open={panel === "legend" && !!plan && !!board}
            onOpenChange={() => setPanel(undefined)}
            anchor={legendRef}
            label="Legend"
            size="legend"
            align="end"
          >
            {board && (
              <PlannerLegend
                colourByEpic={options.colourByEpic}
                groupName={board.names.groupSingular.toLowerCase()}
                hues={board.hues}
                light={light}
              />
            )}
          </PopoverPanel>
          <PopoverPanel
            open={panel === "options" && !!plan}
            onOpenChange={() => setPanel(undefined)}
            anchor={optionsRef}
            label="View options"
            size="options"
            align="end"
          >
            {plan && (
              <PlannerOptions
                levels={plan.levels}
                value={{ ...options, levels: levelsValue }}
                groupName={board?.names.groupSingular.toLowerCase() ?? "group"}
                dateFieldProblems={message?.dateFieldProblems}
                onChange={setOption}
              />
            )}
          </PopoverPanel>
        </div>
        {board && (
          <div className="pl-strip">
            <ReleaseStrip
              start={board.start}
              end={board.end}
              today={today}
              from={visible.from}
              to={visible.to}
              startLabel={monthDay(board.start)}
              endLabel={monthDay(board.end)}
              {...(createdUntil(plan?.cadences ?? []) === undefined
                ? {}
                : {
                    createdUntil: createdUntil(plan?.cadences ?? []) as Day,
                    createdLabel: `sprints created until ${monthDay(createdUntil(plan?.cadences ?? []) as Day)}`,
                  })}
              {...(message?.workEndsBy === undefined
                ? {}
                : {
                    marks: [
                      {
                        day: message.workEndsBy,
                        label: `work ends by ${monthDay(message.workEndsBy)}`,
                      },
                    ],
                  })}
              onCenter={centreOn}
            />
          </div>
        )}
        <div className="pl-main">
          <div
            className="pl-scroll"
            ref={area}
            tabIndex={0}
            aria-label="Release planner board"
            style={{ scrollPaddingTop: axis, scrollPaddingLeft: LABEL_W }}
          >
            {board ? (
              board.teams.length === 0 ? (
                <p className="pl-state">No team has work in this release.</p>
              ) : (
                <TeamsBoard
                  cadences={
                    plan?.cadences.map((c) => ({
                      key: c.key,
                      teams: c.teams,
                      sprints: c.sprints.map((s) => ({
                        start: s.start,
                        end: s.end,
                        label: s.name,
                        members: [],
                        ...(s.projected ? { projected: true as const } : {}),
                      })),
                    })) ?? []
                  }
                  releaseStart={board.start}
                  releaseEnd={board.end}
                  pxPerWeek={pxPerWeek}
                  today={today}
                  now={now}
                  corner={
                    <BoardCorner
                      canFold={toFold !== undefined}
                      canUnfold={toUnfold !== undefined}
                      canToday={today >= board.start && today <= board.end}
                      onFold={() => applyFold(toFold, false)}
                      onUnfold={() => applyFold(toUnfold, true)}
                      onToday={() => controls.toToday(true)}
                    />
                  }
                  layout={board.layout}
                  window={renderWin}
                  lanes={board.laneModels}
                  groups={board.groups}
                  cards={board.cards}
                  items={cardItems ?? board.items}
                  density={density}
                  labels={board.labels}
                  onToggleLane={(team) => {
                    animateFold();
                    if (folds.foldedLanes.has(team)) setFoldedLanes((s) => toggle(s, team));
                    else finding.foldLane(team);
                  }}
                  onToggleGroup={(id) => {
                    hold(`group:${String(id)}`);
                    animateFold();
                    setGroupsOpen((s) => toggle(s, id));
                  }}
                  onToggleCard={(id) => {
                    hold(`card:${String(id)}`);
                    animateFold();
                    setOpen((s) => toggle(s, id));
                  }}
                  onToggleDone={(key) => {
                    animateFold();
                    if (folds.unfolded.has(key)) finding.foldDone(key);
                    else setUnfolded((s) => toggle(s, key));
                  }}
                  onOpen={(id) => send({ type: "openItem", id })}
                  onSelect={(id, shift) => {
                    sug.endPreview();
                    const chained = finding.focus?.chain ? finding.focus.id : undefined;
                    if (shift) return picks.toggle(id, chained);
                    clearPicks();
                    if (chained === id) return finding.endFocus();
                    finding.startFocus({ id, chain: true });
                    walk.startAt(itemToken(id));
                  }}
                  picked={picks.picked}
                  pending={pending}
                  find={walk.board}
                  moved={moved > 0 || folding > 0}
                  beforeMotion={anchor.keep}
                  {...(cellAction ? { cellAction } : {})}
                  {...(creating.length ? { axisRanges: creating } : {})}
                  {...(dragEnabled || dragLocked
                    ? {
                        onDragStart: startDrag,
                        onCardDragStart: (
                          id: number,
                          lane: string,
                          event: PointerEvent<HTMLElement>,
                        ) => {
                          startDrag(id, event, lane);
                        },
                      }
                    : {})}
                  dragLocked={dragLocked}
                  {...(linkEnabled ? { linkHandle: { onStart: (e, id) => startLink(id, e) } } : {})}
                  {...(linking || dragging !== undefined ? { hideLinkHandle: true } : {})}
                  {...(dragging === undefined ? {} : { draggingId: dragging })}
                  {...(draggingGroup ? { draggingGroup } : {})}
                  {...(drop ? { drop } : {})}
                  {...(arrows
                    ? {
                        overlay: (
                          <>
                            <ArrowLayer
                              arrows={arrows.arrows}
                              related={arrows.related}
                              width={boardX(board.end + 1, board.start, pxPerWeek)}
                              height={board.layout.height}
                              clip={arrowClip}
                              onGoTo={goTo}
                              inView={arrowInView}
                              onUnfold={unfoldArrow}
                              hidden={moved > 0 || folding > 0}
                              editing={!write.locked}
                              {...(finding.hits
                                ? { lit: finding.hits, litStrength: options.filterArrows }
                                : {})}
                              {...(finding.focus?.chain
                                ? { chain: `item:${String(finding.focus.id)}` }
                                : {})}
                            />
                            {suggestionBoard.overlay && (
                              <PreviewLayer overlay={suggestionBoard.overlay} />
                            )}
                            <SuggestionPins
                              pins={suggestionBoard.pins}
                              clip={arrowClip}
                              onSelect={selectPin}
                              onBulb={sug.setOnly}
                            />
                          </>
                        ),
                      }
                    : {})}
                />
              )
            ) : error ? (
              <div className="pl-state">
                <ViewState kind="error" title="The release could not be loaded" />
              </div>
            ) : plan ? (
              <p className="pl-state">
                No team has dated sprints in this release. Choose another release or a date range.
              </p>
            ) : (
              <PlannerSkeleton />
            )}
          </div>
          {sug.open && (
            <SuggestionsPanel
              list={sug.list ?? NO_LIST}
              {...(sug.kind ? { kind: sug.kind } : {})}
              {...(sug.only ? { only: sug.only } : {})}
              {...(picked
                ? {
                    selected: {
                      key: picked.key,
                      option: picked.option,
                      ...(sug.answer
                        ? {
                            lines: sug.answer.lines,
                            ...(sug.answer.refusal === undefined
                              ? {}
                              : { refusal: sug.answer.refusal }),
                            ...(sug.answer.changed ? { changed: true } : {}),
                            ...(sug.answer.loads ? { loads: sug.answer.loads } : {}),
                          }
                        : {}),
                      applying: sug.applying?.running === true && sug.applying.key === picked.key,
                    },
                  }
                : {})}
              applied={sug.applied}
              locked={write.locked}
              onKind={sug.setKind}
              onShowAll={() => sug.setOnly()}
              onSelect={selectSuggestion}
              onApply={sug.apply}
              onSecondary={(key) => send({ type: "suggestionSecondary", key })}
              onDismiss={(key, verdict) => send({ type: "dismissSuggestion", key, verdict })}
              onRetry={() => send({ type: "refresh" })}
              onClose={() => sug.setOpen(false)}
            />
          )}
        </div>
        <TimelineFooter
          footer={{ loading: write.text || (message?.footer ?? ""), asleep: [] }}
          busy={loading || write.progress !== undefined}
          {...(write.progress?.what === "move" || write.progress?.what === "split"
            ? { onCancel: write.cancelRelease }
            : {})}
          asleepShown={false}
          line={<EditingLine minutes={write.minutesLeft} />}
          editing={!write.locked}
        />
        <PlannerNotes write={write} hint={hint} />
        <HoverCardHost area={area} render={render} />
        <ChangeLogPanel
          // Its button is drawn once there is a group: "showChanges" can come before that.
          open={panel === "log" && write.groups.length > 0}
          anchor={logRef}
          subtitle={`${label} · ${String(write.groups.length)} ${write.groups.length === 1 ? "change" : "changes"}`}
          groups={write.groups}
          locked={write.locked}
          busy={write.progress !== undefined}
          onUndo={write.undo}
          onOpen={(id) => send({ type: "openItem", id })}
          // Undo opens the move dialog: using it is not an outside press of the popover.
          onClose={() => {
            if (!write.dialog && !write.release) setPanel(undefined);
          }}
        />
        <DragFloat store={drag} />
        <LinkLine store={linkStore} />
        {link && (
          <LinkCardPopover
            anchor={linkAnchor}
            from={link.from}
            to={link.to}
            offers={link.offers}
            ends={linkEnds()}
            writing={linkWriting}
            onChoose={(choice: LinkKind) => {
              setLinkWriting(true);
              send({ type: "linkWrite", link: choice });
            }}
            onCancel={closeLink}
            onClose={closeLink}
          />
        )}
        {showSync && !write.locked && syncDialog && (
          <SyncDialog
            items={sync.items}
            {...(syncChanged ? { changed: true } : {})}
            onConfirm={() => {
              setSyncDialog(false);
              setSyncing(true);
              cancelled.current = false;
              send({ type: "confirmSync" });
            }}
            onCancel={() => {
              setSyncDialog(false);
              send({ type: "cancelSync" });
            }}
          />
        )}
        {write.sprints && (
          <SprintDialog
            key={write.sprints.seq}
            data={write.sprints.data}
            {...(releasePath ? { releasePath } : {})}
            {...(moving ? { moving } : {})}
            error={write.sprints.error}
            onCreate={write.createSprints}
            onCancel={write.cancelSprints}
          />
        )}
        {write.release &&
          (() => {
            const Dialog = write.release.data.mode === "split" ? SplitDialog : ReleaseMoveDialog;
            return (
              <Dialog
                key={write.release.seq}
                data={write.release.data}
                parts={write.release.parts}
                {...(write.release.checking ? { checking: true } : {})}
                error={write.release.error}
                typeOf={(name) =>
                  board?.types.get(name) ?? { name, color: "var(--fg-muted)", icon: "" }
                }
                onTarget={write.releaseTarget}
                onConfirm={write.confirmRelease}
                onRetry={write.retryRelease}
                onCancel={write.cancelRelease}
              />
            );
          })()}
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

/** The finish of the last sprint that exists in Azure DevOps (not projected); undefined when all are projected. */
function createdUntil(
  cadences: readonly { sprints: readonly { end: Day; projected?: true }[] }[],
): Day | undefined {
  const ends = cadences.flatMap((c) => c.sprints.filter((s) => !s.projected).map((s) => s.end));
  return ends.length > 0 ? Math.max(...ends) : undefined;
}
