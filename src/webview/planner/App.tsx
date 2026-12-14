import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { dayOfDate, type Day } from "../../core/planner/dates.ts";
import {
  DEFAULT_STEP,
  LABEL_W,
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
  Button,
  ChangeLogPanel,
  DragGhost,
  HoverCardHost,
  LinkCard,
  LinkDragLayer,
  MoveDialog,
  PlannerHeader,
  PlannerLegend,
  PlannerOptions,
  PlannerSkeleton,
  PlannerToolbar,
  ReleaseStrip,
  SyncBar,
  SprintOverlapNotice,
  SyncDialog,
  TeamsBoard,
  TimelineFooter,
  ViewState,
  axisHeight,
  type EpicsMode,
  type HoverTarget,
  type LinkEndInfo,
} from "../components/index.ts";
import type { Box } from "../../core/planner/routes.ts";
import { useNestedFold, useOverlapFold } from "./overlapFold.ts";
import type { SprintOverlap } from "../../core/planner/cadences.ts";
import type { NestedSelection } from "../../core/planner/release.ts";

const NO_OVERLAPS: readonly SprintOverlap[] = [];
const NO_NESTED: readonly NestedSelection[] = [];
import type { KindOffer, LinkKind } from "../../core/planner/linkEdits.ts";
import { POPOVER_WIDTH } from "../components/Popover/Popover.tsx";
import { placePopover } from "../popover/popoverPlacement.ts";
import type { DrawnArrow } from "../../core/planner/arrows.ts";
import { flashItem } from "../flash.ts";
import { WorkItemHoverCard } from "../components/Popover/WorkItemHover.tsx";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { TeamPaletteProvider } from "../teamPalette.tsx";
import { createPageStore, RenderCount } from "../pageStore.ts";
import { markLinkTargets, markPlannerCards } from "../contextMenu.ts";
import { boardArrows } from "./arrowScene.ts";
import { buildBoard, type Board } from "./board.ts";
import { withOutsideMarks } from "./releaseOutside.ts";
import { ScrollStore, todayHidden, useRenderWindow, usePlannerScroll } from "./usePlannerScroll.ts";
import { usePlannerAnchor } from "./usePlannerAnchor.ts";
import { anchorsInView } from "./anchor.ts";
import { usePlannerPicks } from "./usePlannerPicks.ts";
import { DragStore, useDragValue, usePlannerDrag } from "./usePlannerDrag.ts";
import { LinkStore, useLinkDragState, usePlannerLinkDrag } from "./usePlannerLinkDrag.ts";
import { usePlannerWrite } from "./usePlannerWrite.ts";
import { AvatarProvider, useAvatarStore } from "../avatars.tsx";
import { CapacityPlanner } from "./CapacityPlanner.tsx";
import { CapacitySettingsDialog } from "./CapacitySettingsDialog.tsx";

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
interface Saved {
  step: number;
  density: "compact" | "comfortable";
  open?: number[];
  groupsOpen?: number[];
  unfolded?: string[];
  foldedLanes?: string[];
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

const DEFAULT_OPTIONS: PlanOptionValues = {
  colourByEpic: true,
  hideTitlePrefixes: false,
  refreshOnReturn: true,
  genericLinks: false,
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
  anchor: { left: number; right: number; top: number; bottom: number };
}

/** Space between the target card and the link card, and from the edges of the view. */
const LINK_GAP = 6;
const LINK_MARGIN = 8;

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
  const [panel, setPanel] = useState<"legend" | "options" | undefined>();
  const [logOpen, setLogOpen] = useState(false);
  // The Capacity settings dialog (035), opened from the options panel: the host reads the capacity while it is open.
  const [capacityDialog, setCapacityDialog] = useState(false);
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
  const onWriteMessage = write.onHost;
  const drag = useMemo(() => new DragStore(), []);
  // New links (034): the line in the hand, the card the host answered with and the write that follows its choice.
  const linkStore = useMemo(() => new LinkStore(), []);
  const [link, setLink] = useState<OpenLink | undefined>();
  const [linkWriting, setLinkWriting] = useState(false);
  const linkAt = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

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
        }
        if (page.receive(data)) return;
        const m = data as PlannerHostMessage | undefined;
        if (m && onWriteMessage(m)) return;
        switch (m?.type) {
          case "showChanges":
            setLogOpen(true);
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
              setSyncDialog(true);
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
                    anchor: anchorOf(m.to, linkAt.current),
                  }
                : undefined,
            );
            break;
          case "error":
            setError(m.message);
            break;
          default:
            break;
        }
      },
      [onWriteMessage, page],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
  }, []);

  const options = message?.options ?? DEFAULT_OPTIONS;
  const plan = message?.plan;
  const board = useMemo(
    () =>
      plan
        ? buildBoard({
            plan,
            options,
            epicColours: message?.epicColours ?? {},
            ...(message?.unread ? { unread: message.unread } : {}),
            view: { open, unfolded, groupsOpen, foldedLanes, density, pxPerWeek },
            light,
          })
        : undefined,
    [
      plan,
      options,
      message?.epicColours,
      open,
      unfolded,
      groupsOpen,
      foldedLanes,
      density,
      pxPerWeek,
      light,
    ],
  );

  // The Release page needs the capacity reads for the marks of work assigned outside (045/FR-019).
  useEffect(() => {
    send({ type: "capacityNeeded", visible: true });
  }, [capacityDialog]);
  const cardItems = useMemo(
    () =>
      board
        ? withOutsideMarks(board.items, capacity, () => send({ type: "openCapacityPlanner" }))
        : undefined,
    [board, capacity],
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
  const showSync = !write.locked && message?.dateFields === true;
  const dragEnabled = !write.locked && write.dialog === null && write.progress === undefined;
  // Shift + click picks several cards; a click on a card, on the empty board or Esc lets them go (033 FR-009).
  const releaseKey = plan
    ? plan.release?.kind === "node"
      ? plan.release.path
      : plan.release
        ? `${String(plan.release.start)}..${String(plan.release.end)}`
        : ""
    : "";
  // The right-click menu of the links (034): written on the arrows, lines and tags after each render (windowing adds some).
  useEffect(() => markLinkTargets(document.body, !write.locked));
  const planIds = useMemo(() => new Set(board?.byId.keys() ?? []), [board]);
  const picks = usePlannerPicks(releaseKey, planIds);
  const clearPicks = picks.clear;
  // Assign to… (035/FR-015): the cards' menu context, only offered in PBI estimates while the plan is unlocked.
  useEffect(() =>
    markPlannerCards(document.body, {
      planEditing: !write.locked,
      pbiMode: capacity?.mode === "pbiEstimates",
      picked: picks.picked,
    }),
  );
  const dragging = useDragValue(drag, (s) => s.id);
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
  const closeLink = useCallback((): void => {
    setLink(undefined);
    setLinkWriting(false);
    send({ type: "cancelLink" });
  }, []);
  // Esc closes the open link card; locking the plan does too (nothing can be written).
  useEffect(() => {
    if (!link) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") closeLink();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [link, closeLink]);
  useEffect(() => {
    if (write.locked && link) closeLink();
  }, [write.locked, link, closeLink]);
  const draggingGroup = useDragValue(drag, (s) => s.group);
  const drop = useDragValue(drag, (s) => s.drop);
  const startDrag = usePlannerDrag(drag, {
    area,
    enabled: dragEnabled,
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
    releaseStart: board?.start ?? 0,
    pxPerWeek,
    ...(plan?.nested ? { nested: plan.nested } : {}),
    picked: picks.picked,
    movable: (id) => {
      const item = board?.byId.get(id);
      return (item?.level === "requirement" || item?.level === "bug") && !!item.lane;
    },
    onDrop: write.drop,
    onDropFeature: write.dropFeature,
    onDropSeveral: (ids, day) => {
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
  const hidden = useSyncExternalStore(store.subscribe, () =>
    board ? todayHidden(store.box, board.start, pxPerWeek, today) : false,
  );
  const visible = useVisibleDays(store, board ?? ({ start: 0 } as Board), pxPerWeek);

  // Escape closes the open panel.
  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setPanel(undefined);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panel]);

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

  const epics: EpicsMode =
    !board || board.groupIds.length === 0
      ? "folded"
      : board.groupIds.every((id) => groupsOpen.has(id))
        ? "unfolded"
        : board.groupIds.some((id) => groupsOpen.has(id))
          ? "mixed"
          : "folded";

  const sprintDays = (() => {
    const first = plan?.cadences[0]?.sprints[0];
    return first ? first.end - first.start + 1 : 14;
  })();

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
  const groupName = board?.names.group ?? "";
  const label = message?.releaseLabel ?? "Release";
  const releasePath = plan?.release?.kind === "node" ? plan.release.path : undefined;

  const render = (target: HoverTarget) => {
    const item = board?.byId.get(target.id);
    if (!item || !board) return undefined;
    const sprint = item.iterationPath.split("\\").pop() ?? "";
    return {
      label: `Work item ${String(item.id)}`,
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
          onOpen={(id) => send({ type: "openItem", id })}
        />
      ),
    };
  };

  const axis = axisPx;
  const [overlapFolded, toggleOverlap, unfoldOverlap] = useOverlapFold(
    plan?.overlaps ?? NO_OVERLAPS,
  );
  const [nestedFolded, toggleNested, unfoldNested] = useNestedFold(plan?.nested ?? NO_NESTED);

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
            lock={{
              locked: write.locked,
              ...(write.minutesLeft === undefined ? {} : { minutesLeft: write.minutesLeft }),
            }}
            onLock={write.setLocked}
            changes={write.groups.length}
            logOpen={logOpen}
            onLog={() => setLogOpen((o) => !o)}
            upToDate={message !== undefined && !loading}
            {...(error ? { error } : {})}
            onRefresh={() => {
              unfoldOverlap();
              unfoldNested();
              send({ type: "refresh" });
            }}
            onCapacityPlanner={() => send({ type: "openCapacityPlanner" })}
            legend={
              <Button
                variant="icon"
                icon="info"
                label="Legend"
                expanded={panel === "legend"}
                onClick={() => setPanel(panel === "legend" ? undefined : "legend")}
              />
            }
            options={
              <Button
                variant="icon"
                icon="sliders"
                label="View options"
                expanded={panel === "options"}
                onClick={() => setPanel(panel === "options" ? undefined : "options")}
              />
            }
          />
          {plan?.overlaps?.length || plan?.nested?.length ? (
            <div className="pl-notice">
              <SprintOverlapNotice
                overlaps={plan.overlaps ?? NO_OVERLAPS}
                folded={overlapFolded}
                onToggle={toggleOverlap}
                nested={plan.nested ?? NO_NESTED}
                nestedFolded={nestedFolded}
                onNestedToggle={toggleNested}
              />
            </div>
          ) : null}
          {panel === "legend" && plan && board && (
            <div className="pl-pop pl-pop-legend">
              <PlannerLegend
                colourByEpic={options.colourByEpic}
                groupName={board.names.groupSingular.toLowerCase()}
                hues={board.hues}
                light={light}
              />
            </div>
          )}
          {panel === "options" && plan && (
            <div className="pl-pop pl-pop-options">
              <PlannerOptions
                levels={plan.levels}
                value={{ ...options, levels: levelsValue }}
                groupName={board?.names.groupSingular.toLowerCase() ?? "group"}
                dateFieldProblems={message?.dateFieldProblems}
                onChange={setOption}
                onCapacitySettings={() => {
                  setPanel(undefined);
                  setCapacityDialog(true);
                }}
              />
            </div>
          )}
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
              onCenter={centreOn}
            />
          </div>
        )}
        {showSync && (
          <div className="pl-sync">
            <SyncBar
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
                if (write.progress)
                  setStopped({ done: write.progress.done, total: write.progress.total });
                setSyncing(false);
                send({ type: "cancelSync" });
              }}
            />
          </div>
        )}
        <div className="pl-toolbar">
          <PlannerToolbar
            epics={epics}
            density={density}
            groupName={groupName || "Groups"}
            step={step}
            todayHidden={hidden}
            loading={loading && !board}
            onEpics={(mode) => {
              holdView();
              animateFold();
              setGroupsOpen(mode === "unfolded" ? new Set(board?.groupIds ?? []) : new Set());
            }}
            onDensity={(d) => {
              holdView();
              animateFold();
              setDensity(d);
              setSaved({ density: d });
            }}
            onZoom={(next) => controls.zoomTo(next)}
            onToday={() => controls.toToday(true)}
            onMove={(direction) =>
              controls.moveDays(direction === "back" ? -sprintDays : sprintDays)
            }
          />
        </div>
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
                summary={`${String(board.teams.length)} ${board.teams.length === 1 ? "team" : "teams"}`}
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
                  setFoldedLanes((s) => toggle(s, team));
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
                  setUnfolded((s) => toggle(s, key));
                }}
                onOpen={(id) => send({ type: "openItem", id })}
                onSelect={(id, shift) => {
                  if (shift) picks.toggle(id);
                  else clearPicks();
                }}
                picked={picks.picked}
                pending={pending}
                moved={moved > 0 || folding > 0}
                beforeMotion={anchor.keep}
                {...(dragEnabled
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
                {...(linkEnabled ? { linkHandle: { onStart: (e, id) => startLink(id, e) } } : {})}
                {...(linking || dragging !== undefined ? { hideLinkHandle: true } : {})}
                {...(dragging === undefined ? {} : { draggingId: dragging })}
                {...(draggingGroup ? { draggingGroup } : {})}
                {...(drop ? { drop } : {})}
                {...(arrows
                  ? {
                      overlay: (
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
                        />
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
        <TimelineFooter
          footer={{ loading: write.text || (message?.footer ?? ""), asleep: [] }}
          busy={loading || write.progress !== undefined}
        />
        <HoverCardHost area={area} render={render} />
        {logOpen && (
          <div className="pl-log">
            <ChangeLogPanel
              subtitle={`${label} · ${String(write.groups.length)} ${write.groups.length === 1 ? "change" : "changes"}`}
              groups={write.groups}
              locked={write.locked}
              busy={write.progress !== undefined}
              onUndo={write.undo}
              onClose={() => setLogOpen(false)}
            />
          </div>
        )}
        <DragFloat store={drag} />
        <LinkLine store={linkStore} />
        {link && (
          <LinkPlace anchor={link.anchor}>
            <LinkCard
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
            />
          </LinkPlace>
        )}
        {showSync && syncDialog && (
          <SyncDialog
            items={sync.items}
            {...(syncChanged ? { changed: true } : {})}
            onConfirm={() => {
              setSyncDialog(false);
              setSyncing(true);
              send({ type: "confirmSync" });
            }}
            onCancel={() => {
              setSyncDialog(false);
              send({ type: "cancelSync" });
            }}
          />
        )}
        {capacityDialog && (
          <CapacitySettingsDialog
            capacity={capacity}
            {...(plan?.levels.requirement.name
              ? { requirementPlural: plan.levels.requirement.name }
              : {})}
            needsRead
            onClose={() => setCapacityDialog(false)}
          />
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

/** The target card's box, or the point of the drop when the card is gone (viewport pixels). */
function anchorOf(id: number, at: { x: number; y: number }): OpenLink["anchor"] {
  const rect = document
    .querySelector<HTMLElement>(`[data-card-id="${String(id)}"]`)
    ?.getBoundingClientRect();
  return rect
    ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
    : { left: at.x, right: at.x, top: at.y, bottom: at.y };
}

/** The link card of the popover, under the target card (above it when there is no room), inside the view. */
function LinkPlace({ anchor, children }: { anchor: OpenLink["anchor"]; children: ReactNode }) {
  const view = document.documentElement.clientWidth || POPOVER_WIDTH;
  const { left, width } = placePopover({
    anchorLeft: anchor.left,
    anchorRight: anchor.right,
    viewWidth: view,
    preferredWidth: POPOVER_WIDTH,
    margin: LINK_MARGIN,
    align: "start",
  });
  const below = anchor.bottom < window.innerHeight * 0.55;
  return (
    <div
      className="pl-link-pop"
      style={{
        left,
        width,
        ...(below
          ? { top: anchor.bottom + LINK_GAP }
          : { bottom: window.innerHeight - anchor.top + LINK_GAP }),
      }}
    >
      {children}
    </div>
  );
}

/** The finish of the last sprint that exists in Azure DevOps (not projected); undefined when all are projected. */
function createdUntil(
  cadences: readonly { sprints: readonly { end: Day; projected?: true }[] }[],
): Day | undefined {
  const ends = cadences.flatMap((c) => c.sprints.filter((s) => !s.projected).map((s) => s.end));
  return ends.length > 0 ? Math.max(...ends) : undefined;
}
