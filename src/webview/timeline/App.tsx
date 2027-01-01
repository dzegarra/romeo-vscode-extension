import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  IterationPicker,
  OptionsPanel,
  PeoplePicker,
  PersonSection,
  ScopeToggle,
  TimelineLegend,
  BoardZoom,
  type LegendState,
  type ViewOptionName,
  BoardAxis,
  BoardGrid,
  BoardNowLine,
  TeamBadge,
  BoardCorner,
  TimelineFooter,
  BranchLane,
  TimelineHeader,
  FindBox,
  PopoverPanel,
  TimelineRow,
  TimelineSection,
  dayX,
  ViewState,
  dayOffRuns,
  gridVars,
  type AxisRange,
  type GridBand,
  type GridDaysOff,
} from "../components/index.ts";
import type { FindState } from "../../core/find/query.ts";
import {
  findProperties,
  findRows,
  findTypes,
  findValues,
  pathTo,
  sectionToken,
} from "../../core/timeline/find.ts";
import { BoardFilter } from "../components/BoardFilter/BoardFilter.tsx";
import { FilterChips } from "../components/FilterChips/FilterChips.tsx";
import { useFilters } from "../find/useFilters.tsx";
import { useFind, useFindWalk } from "../find/useFind.ts";
import { nowPosition } from "../../core/board/timeScale.ts";
import { dayOfDate } from "../../core/planner/dates.ts";
import { axisScale, spanDays, timelineRows } from "../../core/timeline/boardRows.ts";
import {
  levelToFold,
  levelToUnfold,
  rowsToFold,
  rowsToUnfold,
} from "../../core/timeline/foldLevels.ts";
import { DEFAULT_VIEW, type RowAction, type TimelineView } from "../../core/timeline/types.ts";
import {
  dayMinWidth,
  isZoomWheel,
  nextZoomIn,
  nextZoomOut,
  scrollAfterZoom,
  scrollForNow,
  wheelZoom,
  zoomKeyName,
  DEFAULT_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
} from "../../core/timeline/zoom.ts";
import type {
  BranchLaneView,
  Section,
  SectionId,
  TimelineHostMessage,
  TimelineMessage,
  TimelineOption,
  TimelineModel,
  TimelineRow as Row,
} from "../timelineProtocol.ts";
import { revealOf } from "../timelineProtocol.ts";
import { TeamPaletteProvider } from "../teamPalette.tsx";
import { AvatarProvider, useAvatarStore, type AvatarStore } from "../avatars.tsx";
import { markMenuTargets } from "../contextMenu.ts";
import { menuFlagsOf, type MenuFlagsMap } from "../menuFlagsMessage.ts";
import { MenuFlagsContext } from "../components/Popover/menuFlagsContext.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { createPageStore, RenderCount, type PageStore } from "../pageStore.ts";
import {
  DEFAULT_LABEL_WIDTH,
  MIN_LABEL_WIDTH,
  clampLabelWidth,
  sanitizeLabelWidth,
} from "../../core/timeline/labelWidth";
import { LabelResizer } from "../LabelResizer.tsx";
import { OffStrip } from "./OffStrip.tsx";
import { useDragPan } from "./useDragPan.ts";
import { REVEAL_EVENT, VirtualFlow } from "../virtual/VirtualFlow.tsx";

interface TimelineRowItemProps {
  row: Row;
  density: "normal" | "compact";
  eventsAlwaysVisible: boolean | undefined;
  dayCount: number;
  flashed: boolean;
  /** The search's looks (042/FR-004): the row's own, and its children's as strings, so the memo holds. */
  lit: boolean;
  current: boolean;
  litChildren: string | undefined;
  currentChild: string | undefined;
  flashedChild: string | undefined;
  onHoverPr: (key: string) => void;
  onToggle: (id: string, open: boolean) => void;
}

const onRowAction = (a: RowAction): void =>
  send(
    a.kind === "createPr"
      ? { type: "createPr", taskId: Number(a.key) }
      : a.kind === "checkout"
        ? { type: "checkout", key: a.key }
        : { type: "openPr", key: a.key },
  );
const onRowOpenItem = (id: number, kind: "item" | "pr"): void =>
  send(kind === "pr" ? { type: "openPr", key: String(id) } : { type: "openItem", id });

/** One row, redrawn only when it (or the view) changes: unchanged rows keep their identity (037 FR-002). */
const TimelineRowItem = memo(function TimelineRowItem({
  row: r,
  onHoverPr,
  ...rest
}: TimelineRowItemProps) {
  return (
    // Inside the memo: a Profiler re-created by a re-rendering parent fires even when its child bails out.
    <RenderCount id="TimelineRow">
      <TimelineRow
        row={r}
        {...rest}
        // Another person's row has no button, and its commits are never read (015 FR-010).
        onHoverPr={r.readOnly ? undefined : onHoverPr}
        onAction={r.readOnly ? undefined : onRowAction}
        onOpenItem={onRowOpenItem}
      />
    </RenderCount>
  );
});

/** The row `id` is this row or one of its children, at any depth. */
function hasRow(r: Row, id: string): boolean {
  return r.id === id || (r.children?.some((c) => hasRow(c, id)) ?? false);
}
const rowsHave = (rows: Row[], id: string): boolean => rows.some((r) => hasRow(r, id));
const personHas = (p: TimelineModel["personSections"][number], id: string): boolean =>
  p.sections.some((s) => rowsHave(s.rows, id));
const NO_HITS: ReadonlySet<string> = new Set();
const NO_TARGETS: readonly { token: string }[] = [];
/** The search's part of the page's saved state (042/FR-005). */
interface FindSaved {
  find?: FindState;
  /** The current match, so it stays one after a reload of the page. */
  findCurrent?: string | undefined;
}
/** How long the folds take to open: a row is scrolled to once it is where it stays. */
const OPENING_MS = 250;
/** Heights taken for rows and people until they are measured (037 FR-006). */
const ROW_ESTIMATE = { normal: 56, compact: 36 } as const;
const PERSON_ESTIMATE = 260;
/** The width of the person cells in Whole team (the board's `--section-col`). */
const SECTION_COL = 140;
const rowsHaveOne = (r: Row, id: string): boolean => hasRow(r, id);

/** The right padding of `.tl-grid` (page.css). */
const GRID_PAD = 20;

const send = (m: TimelineMessage): void => vsCodeApi().postMessage(m);

/** The row is all between the pinned axis and the foot of the scroll area. */
function inView(row: Element, scroller: HTMLElement): boolean {
  const r = row.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const axis = scroller.querySelector(".tl-axis-row")?.getBoundingClientRect().height ?? 0;
  return r.top >= view.top + axis && r.bottom <= view.bottom;
}

/** The rows of `patch` replace the rows with the same id, at any depth. */
function patchRows(rows: Row[], patch: Row[]): Row[] {
  return rows.map((r) => {
    const p = patch.find((x) => x.id === r.id);
    const next = p ?? r;
    return next.children ? { ...next, children: patchRows(next.children, patch) } : next;
  });
}

/** Ids of the rows that are open, at any depth. */
function openIds(rows: Row[]): string[] {
  return rows.flatMap((r) => [
    ...(r.expanded ? [r.id] : []),
    ...(r.children ? openIds(r.children) : []),
  ]);
}

/** Set `expanded` on the row `id` (the host sends the children with the next model). */
function setOpen(rows: Row[], id: string, open: boolean): Row[] {
  return rows.map((r) =>
    r.id === id
      ? {
          ...r,
          expanded: open,
          children: open ? r.children : undefined,
          // Closed, the search still looks into them until the host's next model says so.
          ...(!open && r.children ? { inside: r.children } : {}),
        }
      : r.children
        ? { ...r, children: setOpen(r.children, id, open) }
        : r,
  );
}

/** Set `expanded` on every row whose id is in `ids`, at any depth. */
function setManyOpen(rows: Row[], ids: ReadonlySet<string>, open: boolean): Row[] {
  return rows.map((r) => {
    const here = ids.has(r.id);
    const kids = r.children ? setManyOpen(r.children, ids, open) : undefined;
    return here
      ? {
          ...r,
          expanded: open,
          children: open ? kids : undefined,
          ...(!open && r.children ? { inside: r.children } : {}),
        }
      : kids
        ? { ...r, children: kids }
        : r;
  });
}

/** `change` applied to the sections of Mine and to those of every person (the user's are in both). */
function mapSections(
  model: TimelineModel,
  change: (sections: Section[]) => Section[],
): TimelineModel {
  return {
    ...model,
    sections: change(model.sections),
    personSections: model.personSections.map((p) => ({
      ...p,
      sections: change(p.sections),
    })),
  };
}

/** What is drawn: in Whole team, the sections of every person; else Mine's. */
function drawnSections(model: TimelineModel | undefined): Section[] {
  if (!model) return [];
  return model.scope === "team" && model.personSections.length > 0
    ? model.personSections.flatMap((p) => p.sections)
    : model.sections;
}

/** "3 open · 2 done": what a person has, from the rows of their sections. */
function countOf(sections: Section[]): string {
  const rows = (id: Section["id"]) => sections.find((s) => s.id === id)?.rows.length ?? 0;
  return [`${rows("inProgress")} open`, rows("done") > 0 ? `${rows("done")} done` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** The process states of the items drawn (their state bars), for the legend. */
function legendStates(sections: Section[]): LegendState[] {
  const seen = new Map<string, LegendState>();
  const walk = (rows: Row[]) => {
    for (const r of rows) {
      for (const sp of r.spans) {
        if (sp.kind !== "state" || sp.waiting) continue;
        const look = sp.notStarted !== undefined ? "proposed" : sp.dashed ? "review" : "progress";
        const colour = sp.colour ?? "var(--fg-muted)";
        seen.set(`${sp.label}|${look}|${sp.notStarted ?? ""}|${colour}`, {
          name: sp.label,
          colour,
          look,
          notStarted: sp.notStarted,
        });
      }
      if (r.children) walk(r.children);
    }
  };
  for (const s of sections) walk(s.rows);
  return [...seen.values()];
}

const isMac = (): boolean => /Mac|iPhone|iPad/.test(navigator.platform);

// Bars in days of the axis: [from, length].
const SKELETON = [
  [62, [0.4, 2.6], [3.4, 3.6], [7.4, 2.2]],
  [48, [1, 4.8], [6.2, 3.4]],
  [70, [0, 2.2], [2.6, 1.9], [5, 3.6]],
] as const;

function Skeleton() {
  return (
    <div aria-hidden="true">
      {SKELETON.map(([w, ...bars]) => (
        <div key={w} className="sk-row">
          <div className="sk-label">
            <span className="sk-pills">
              <span className="sk-pill" />
              <span className="sk-pill short" />
            </span>
            <span className="sk-line" style={{ width: `${String(w)}%` }} />
          </div>
          <div className="sk-lane">
            {bars.map(([left, width]) => (
              <span
                key={left}
                className="sk-bar"
                style={{
                  left: dayX(left),
                  width: `calc(var(--day-width) * ${String(width)})`,
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// The Sprint timeline page (014): it draws the model the host posts and posts what the reader
// does. The view options start from `model.view` and are kept by the host (`setOption`).

/** How long a row stays flashed (022 FR-009: OLD row-flash-long). */
const FLASH_MS = 10_000;

export function App(props: { initialLabelWidth?: number }) {
  const avatars = useAvatarStore();
  const [page] = useState(() => createPageStore<TimelineModel>((m) => vsCodeApi().postMessage(m)));
  const teamPalette = page.usePage((m) => m.teamPalette);
  return (
    <AvatarProvider store={avatars}>
      <TeamPaletteProvider palette={teamPalette}>
        <RenderCount id="TimelineView">
          <AppBody {...props} avatars={avatars} page={page} />
        </RenderCount>
      </TeamPaletteProvider>
    </AvatarProvider>
  );
}

function AppBody({
  initialLabelWidth = DEFAULT_LABEL_WIDTH,
  avatars,
  page,
}: {
  /** The width stored by the host, so the first render (the skeleton too) already uses it. */
  initialLabelWidth?: number;
  avatars: AvatarStore;
  page: PageStore<TimelineModel>;
}) {
  const [storedWidth, setStoredWidth] = useState(() => sanitizeLabelWidth(initialLabelWidth));
  const screenRef = useRef<HTMLDivElement>(null);
  const [panelWidth, setPanelWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const el = screenRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      setPanelWidth(el.clientWidth);
    });
    ro.observe(el);
    setPanelWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  // A narrow panel clamps what is drawn; the stored width is kept.
  const labelWidth = clampLabelWidth(storedWidth, panelWidth);
  const model = page.usePage((m) => m);
  // Whole team: a column of person cells before the row labels; `labelWidth` is the row labels' (what the handle moves).
  const columns = model?.scope === "team" && model.personSections.length > 0;
  const sectionCol = columns ? SECTION_COL : 0;
  const pinnedWidth = labelWidth + sectionCol;
  /** The reader's own changes (folds, opened rows) show at once; the host's next model replaces them. */
  const setModel = useCallback(
    (
      change: TimelineModel | ((cur: TimelineModel | undefined) => TimelineModel | undefined),
    ): void =>
      page.store.setState((s) => ({
        model: typeof change === "function" ? change(s.model) : change,
      })),
    [page],
  );
  const [view, setView] = useState<TimelineView>(DEFAULT_VIEW);
  const hostView = useRef<TimelineView>(DEFAULT_VIEW);
  const [panel, setPanel] = useState<"legend" | "options" | undefined>();
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  // A jump to a row that a virtual list has not mounted: scroll to it, look again.
  const revealTries = useRef(0);
  const [revealTick, setRevealTick] = useState(0);
  const [scrollWidth, setScrollWidth] = useState(0);
  // Height of the pinned axis row: a person's header sticks right under it.
  const [axisHeight, setAxisHeight] = useState(0);
  const [axisRow, setAxisRow] = useState<HTMLDivElement | null>(null);
  const pendingScroll = useRef<number | undefined>(undefined);
  // The reader moved the view (scroll, drag, zoom): the opening position is not applied again.
  const handsOff = useRef(false);
  const applied = useRef<number | undefined>(undefined);
  /** What the host knows of each target, for the right-click menu (017). */
  const [menuFlags, setMenuFlags] = useState<MenuFlagsMap>({});
  /** The lanes of the watched branches, below the work rows (024). */
  const [branchLanes, setBranchLanes] = useState<BranchLaneView[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [flashed, setFlashed] = useState<string | undefined>();
  const unfolding = useRef<string | undefined>(undefined);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useHostMessages(
    useCallback(
      (data: unknown) => {
        if (avatars.receive(data)) return;
        if (page.receive(data)) return;
        const flags = menuFlagsOf(data);
        if (flags) {
          setMenuFlags(flags);
          return;
        }
        const revealId = revealOf(data);
        if (revealId !== undefined) {
          setJumpTo(String(revealId));
          return;
        }
        const m = data as TimelineHostMessage | undefined;
        if (m?.type === "branchLanes") setBranchLanes(m.lanes);
        else if (m?.type === "rowsPatch")
          setModel((cur) =>
            cur
              ? mapSections(cur, (sections) =>
                  sections.map((s) => ({
                    ...s,
                    rows: patchRows(s.rows, m.rows),
                  })),
                )
              : cur,
          );
      },
      [avatars, page, setModel],
    ),
  );
  // The targets drawn now get their menu context (017; the components write what identifies them).
  useEffect(() => markMenuTargets(document.body, menuFlags));
  useEffect(() => {
    send({ type: "ready" });
    return () => clearTimeout(flashTimer.current);
  }, []);

  // The page starts from the host's view and follows it when a value of it changes (a settings edit);
  // a value the host did not change keeps what the reader did here (the host saves zoom late).
  const hostViewNow = model?.view;
  useEffect(() => {
    if (!hostViewNow) return;
    setViewSynced(true);
    const before = hostView.current;
    hostView.current = hostViewNow;
    setView((cur) => {
      const next = { ...cur } as Record<string, unknown>;
      for (const k of Object.keys(hostViewNow) as (keyof TimelineView)[])
        if (hostViewNow[k] !== before[k]) next[k] = hostViewNow[k];
      return next as unknown as TimelineView;
    });
  }, [hostViewNow]);

  const hovered = useRef(new Set<string>());
  const hoverPr = useCallback((key: string) => {
    if (hovered.current.has(key)) return;
    hovered.current.add(key);
    send({ type: "hoverPr", key });
  }, []);

  // The host takes the FULL set of open ids on each change; the page shows it at once.
  const applyOpen = useCallback(
    (next: TimelineModel) => {
      setModel(next);
      send({
        type: "expand",
        ids: [...new Set(drawnSections(next).flatMap((s) => openIds(s.rows)))],
      });
    },
    [setModel],
  );
  // Read through a ref so the handler keeps its identity and the memo rows are not redrawn by it.
  const modelNow = useRef(model);
  modelNow.current = model;
  const toggle = useCallback(
    (id: string, open: boolean) => {
      const cur = modelNow.current;
      if (!cur) return;
      applyOpen(
        mapSections(cur, (sections) =>
          sections.map((s) => ({ ...s, rows: setOpen(s.rows, id, open) })),
        ),
      );
    },
    [applyOpen],
  );
  // Fold or unfold one level, the sections being the outermost level: rows go as the full set
  // of open ids (like a single toggle), sections as one `setFolds`.
  // In Whole team the rows of every open person count; the sections level is the user's own (014's).
  const levels = useMemo(() => {
    type TeamSections = {
      persons: string[];
      sections: { person: string; you: boolean; section: SectionId }[];
    };
    type Level =
      | { rows: string[] }
      | { sections: SectionId[] }
      | { team: TeamSections }
      | undefined;
    if (!model) return { toFold: undefined as Level, toUnfold: undefined as Level };
    if (model.scope !== "team" || model.personSections.length === 0)
      return {
        toFold: levelToFold(model.sections),
        toUnfold: levelToUnfold(model.sections),
      };
    // Whole team: the corner works on the people of the view, not only on the user.
    const people = model.personSections;
    const open = people.filter((p) => !p.folded);
    const openSections = open.flatMap((p) => p.sections).filter((s) => !s.folded);
    const rowsDown = rowsToFold(openSections.flatMap((s) => s.rows));
    const rowsUp = rowsToUnfold(openSections.flatMap((s) => s.rows));
    const pick = (list: typeof people, folded: boolean) =>
      list.flatMap((p) =>
        p.sections
          .filter((s) => s.folded === folded && s.rows.length > 0)
          .map((s) => ({ person: p.id, you: p.you, section: s.id })),
      );
    const closing = pick(open, false);
    const opening = pick(open, true);
    const foldedPersons = people.filter((p) => p.folded).map((p) => p.id);
    return {
      toFold: (rowsDown.length > 0
        ? { rows: rowsDown }
        : closing.length > 0
          ? { team: { persons: [], sections: closing } }
          : open.length > 0
            ? { team: { persons: open.map((p) => p.id), sections: [] } }
            : undefined) as Level,
      toUnfold: (foldedPersons.length > 0 || opening.length > 0
        ? { team: { persons: foldedPersons, sections: opening } }
        : rowsUp.length > 0
          ? { rows: rowsUp }
          : undefined) as Level,
    };
  }, [model]);
  const { toFold, toUnfold } = levels;
  const setLevel = useCallback(
    (level: typeof toFold, open: boolean) => {
      if (!model || !level) return;
      if ("team" in level) {
        const { persons, sections } = level.team;
        const key = (person: string, section: string) => `${person}|${section}`;
        const keys = new Set(sections.map((x) => key(x.person, x.section)));
        const folding = new Set(persons);
        const touched = (p: { id: string }, s: Section) => keys.has(key(p.id, s.id));
        setModel((cur) =>
          cur
            ? {
                ...cur,
                sections: cur.sections.map((s) =>
                  sections.some((x) => x.you && x.section === s.id) ? { ...s, folded: !open } : s,
                ),
                personSections: cur.personSections.map((p) => ({
                  ...p,
                  folded: folding.has(p.id) ? !open : p.folded,
                  sections: p.sections.map((s) => (touched(p, s) ? { ...s, folded: !open } : s)),
                })),
              }
            : cur,
        );
        for (const id of persons) send({ type: "foldPerson", id });
        const mine = sections.filter((x) => x.you).map((x) => x.section);
        if (mine.length > 0) send({ type: "setFolds", sections: mine, folded: !open });
        for (const x of sections)
          if (!x.you)
            send({ type: "foldPersonSection", id: x.person, section: x.section, folded: !open });
        return;
      }
      if ("sections" in level) {
        const ids = new Set<string>(level.sections);
        setModel((cur) =>
          cur
            ? {
                ...cur,
                sections: cur.sections.map((s) => (ids.has(s.id) ? { ...s, folded: !open } : s)),
                personSections: cur.personSections.map((p) =>
                  p.you
                    ? {
                        ...p,
                        sections: p.sections.map((s) =>
                          ids.has(s.id) ? { ...s, folded: !open } : s,
                        ),
                      }
                    : p,
                ),
              }
            : cur,
        );
        send({ type: "setFolds", sections: level.sections, folded: !open });
        return;
      }
      const set = new Set(level.rows);
      applyOpen(
        mapSections(model, (sections) =>
          sections.map((s) => ({ ...s, rows: setManyOpen(s.rows, set, open) })),
        ),
      );
    },
    [model, applyOpen],
  );

  // A jump to a row opens what hides it first: the person, the section and the item around a Task or pull request
  // row. The row flashes once it is drawn.
  const [jumpTo, setJumpTo] = useState<string | undefined>();
  // A jump of the search's walk scrolls only when the row is not all in view (042/FR-002).
  const ifNeeded = useRef(false);
  const opening = useRef(false);
  const jump = useCallback((id: string, onlyIfNeeded?: boolean) => {
    ifNeeded.current = onlyIfNeeded === true;
    unfolding.current = undefined;
    // Off first, so the same row flashes again.
    setFlashed(undefined);
    setJumpTo(id);
  }, []);
  useEffect(() => {
    if (jumpTo === undefined || !model) return;
    // Mine: the user's sections; Whole team: the person's header and section the row is under.
    const path = pathTo(model, jumpTo);
    const person = path?.person
      ? model.personSections.find((p) => p.id === path.person)
      : undefined;
    const section = (person ? person.sections : model.sections).find((s) => s.id === path?.section);
    if (!path || !section) {
      setJumpTo(undefined);
      return;
    }
    if (person?.folded || section.folded) {
      // One step per model: the person's header, then their section. Each step is sent once
      // (a model that is not unfolded yet must not toggle it back).
      const step = person?.folded
        ? `person:${person.id}`
        : `section:${person?.id ?? ""}:${section.id}`;
      if (unfolding.current !== step) {
        unfolding.current = step;
        opening.current = true;
        if (person?.folded) send({ type: "foldPerson", id: person.id });
        else if (person && !person.you)
          send({
            type: "foldPersonSection",
            id: person.id,
            section: section.id,
            folded: false,
          });
        else send({ type: "fold", section: section.id });
      }
      return; // the next model comes unfolded: this effect runs again
    }
    const parent = path.parent ? section.rows.find((r) => r.id === path.parent) : undefined;
    if (parent && !parent.children?.some((c) => c.id === jumpTo)) {
      const step = `row:${parent.id}`;
      if (unfolding.current !== step) {
        unfolding.current = step;
        opening.current = true;
        toggle(parent.id, true);
      }
      return; // the host sends the children
    }
    unfolding.current = undefined;
    if (opening.current) {
      opening.current = false;
      const wait = window.setTimeout(() => setRevealTick((n) => n + 1), OPENING_MS);
      return () => window.clearTimeout(wait);
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = document.querySelector(`[data-row-id="${CSS.escape(jumpTo)}"]`);
    if (!target && scrollEl && revealTries.current < 10) {
      // A virtual list does not mount every row: ask the lists to scroll to it, then look again.
      revealTries.current += 1;
      scrollEl.dispatchEvent(new CustomEvent(REVEAL_EVENT, { detail: jumpTo }));
      const retry = window.setTimeout(() => setRevealTick((n) => n + 1), 60);
      return () => window.clearTimeout(retry);
    }
    revealTries.current = 0;
    setJumpTo(undefined);
    setFlashed(jumpTo);
    if (!ifNeeded.current || !target || !scrollEl || !inView(target, scrollEl))
      target?.scrollIntoView?.({
        block: "center",
        behavior: calm ? "auto" : "smooth",
      });
    // The host's `reveal` sets no flag: it centres.
    ifNeeded.current = false;
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashed(undefined), FLASH_MS);
  }, [jumpTo, model, scrollEl, revealTick, toggle]);

  // The search and the filters (042/FR-018, 062/FR-011): typing and ticking open nothing; only Up and Down open and scroll, through `jump`.
  const [saved, setSaved] = useVsCodeState<FindSaved>({});
  const find = useFind({
    saved: saved.find,
    onSave: useCallback((next: FindState) => setSaved({ find: next }), [setSaved]),
  });
  const found = useMemo(
    () => (model ? findRows(model, find.state) : undefined),
    [model, find.state],
  );
  // The match saved before a reload of the page is current again, without scrolling.
  const [start, setStart] = useState(() =>
    saved.findCurrent ? { token: saved.findCurrent, reveal: false } : undefined,
  );
  const walk = useFindWalk({
    hits: found?.hits ?? NO_HITS,
    targets: found?.targets ?? NO_TARGETS,
    reveal: useCallback(({ token }: { token: string }) => jump(token, true), [jump]),
    start,
  });
  const current = walk.current?.token;
  const ready = model?.state === "ready";
  // Taken once: the walk goes on from there.
  useEffect(() => {
    if (ready && start) setStart(undefined);
  }, [ready, start]);
  useEffect(() => {
    if (ready && !start) setSaved({ findCurrent: current });
  }, [ready, start, current, setSaved]);
  // Nothing matched: nothing fades.
  const lit = found && found.hits.size > 0 ? found.lit : undefined;

  const state = model?.state ?? "loading";
  const loading = state === "loading";
  const filterBoard = loading ? undefined : model;
  const types = useMemo(() => (filterBoard ? findTypes(filterBoard) : undefined), [filterBoard]);
  const filters = useFilters({
    filters: find.state.filters,
    board: filterBoard,
    findProperties,
    findValues,
    types,
  });
  const filterRef = useRef<HTMLButtonElement>(null);
  const iterations = model?.iterations ?? [];
  const axis = model?.axis;
  const days = axis?.days.length ?? 12;
  const laneWidth = Math.max(0, scrollWidth - pinnedWidth - GRID_PAD);
  // A day is 64 px at 100 %; the days do not stretch to fill the panel (058).
  const dayWidth = dayMinWidth(view.zoom);
  const scale = useMemo(
    () => (axis ? axisScale(axis.days, dayWidth) : undefined),
    [axis, dayWidth],
  );
  // Where now is: today plus the share of the working hours elapsed. `nowMs` is the moment the model was built.
  const nowDate = useMemo(() => (axis ? new Date(axis.nowMs) : undefined), [axis]);
  const todayDay = nowDate ? dayOfDate(nowDate) : undefined;
  const nowDay = nowDate ? nowPosition(nowDate, model?.view.workingHours) : undefined;
  const todayDrawn = scale?.days.some((d) => d.day === todayDay) ?? false;
  const nowX = scale && todayDrawn && nowDay !== undefined ? scale.x(nowDay) : undefined;
  const sprintRows = useMemo(
    () =>
      timelineRows(iterations, {
        merge: view.mergeSprints !== false,
        ...(todayDay === undefined ? {} : { today: todayDay }),
      }),
    [iterations, view.mergeSprints, todayDay],
  );
  const scopeTeam = model?.scope === "team";
  const ranges = useMemo<AxisRange[]>(() => {
    if (!axis || !scale) return [];
    const out: AxisRange[] = dayOffRuns(axis.days).map(([a, b]) => ({
      kind: "band",
      ...spanDays(scale, a, b),
    }));
    if (scopeTeam) {
      const first = scale.days[0]?.day ?? 0;
      out.push({
        kind: "custom",
        key: "off",
        from: first,
        to: (scale.days.at(-1)?.day ?? first) + 1,
        render: ({ x }) => <OffStrip days={axis.days} scale={scale} x={x} />,
      });
    } else {
      axis.days.forEach((d, i) => {
        if (d.off && !d.dayOff)
          out.push({
            kind: "mark",
            day: scale.days[i]?.day ?? 0,
            text: "OFF",
            title: `Off on ${d.label}`,
          });
      });
    }
    return out;
  }, [axis, scale, scopeTeam]);
  const gridBands = useMemo<GridBand[]>(
    () => ranges.flatMap((r) => (r.kind === "band" ? [{ from: r.from, to: r.to }] : [])),
    [ranges],
  );
  // One band for the whole body: the lines at each sprint start (the rows are people and sections, not sprint rows).
  const sprintBands = useMemo(
    () => [
      {
        top: 0,
        sprints: sprintRows.flatMap((r) =>
          r.lanes.flat().flatMap((c) => (c.kind === "sprint" ? [c] : [])),
        ),
      },
    ],
    [sprintRows],
  );
  // Mine: the user's own days off, hatched over every row (TIMELINE-62).
  const mineDaysOff = useMemo<GridDaysOff[]>(() => {
    if (!scale || loading || !model) return [];
    if (model.scope === "team" && model.personSections.length > 0) return [];
    return Object.values(model.daysOff.byPerson)
      .flat()
      .map((sp) => ({ top: 0, ...spanDays(scale, sp.from, sp.to), title: sp.title }));
  }, [scale, loading, model]);

  useEffect(() => {
    if (!scrollEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setScrollWidth(scrollEl.clientWidth));
    ro.observe(scrollEl);
    setScrollWidth(scrollEl.clientWidth);
    return () => ro.disconnect();
  }, [scrollEl]);

  useLayoutEffect(() => {
    if (!axisRow) return setAxisHeight(0);
    // Rounded up and one px less: the header slides 1 px under the axis, never a gap (fractional heights).
    const measure = () =>
      setAxisHeight(Math.max(0, Math.ceil(axisRow.getBoundingClientRect().height) - 1));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(axisRow);
    return () => ro.disconnect();
  }, [axisRow]);

  // Zoom: it applies at once and is sent; the host saves it a moment later. The day under `cursorX`
  // (from the left edge of the scroll area) stays where it is.
  const live = useRef({ view, dayWidth, pinnedWidth, laneWidth });
  live.current = { view, dayWidth, pinnedWidth, laneWidth };
  const applyZoom = useCallback(
    (next: number, cursorX?: number) => {
      const cur = live.current;
      if (next === cur.view.zoom) return;
      handsOff.current = true;
      const nextWidth = dayMinWidth(next);
      if (scrollEl && nextWidth !== cur.dayWidth) {
        pendingScroll.current = scrollAfterZoom(
          scrollEl.scrollLeft,
          cursorX ?? cur.pinnedWidth + cur.laneWidth / 2,
          cur.pinnedWidth,
          nextWidth / cur.dayWidth,
        );
      }
      setView((v) => ({ ...v, zoom: next }));
      send({ type: "setOption", option: { name: "zoom", value: next } });
    },
    [scrollEl],
  );
  // The now line sits near the right edge of the visible lanes; the vertical scroll is kept. The
  // Today button and the first draw share this.
  const nowLeft = useCallback((): number | undefined => {
    if (!scrollEl || nowX === undefined) return undefined;
    return scrollForNow(nowX, live.current.pinnedWidth, scrollEl.clientWidth);
  }, [scrollEl, nowX]);
  const scrollToToday = useCallback(() => {
    const left = nowLeft();
    if (!scrollEl || left === undefined) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollEl.scrollTo({ left, behavior: calm ? "auto" : "smooth" });
  }, [scrollEl, nowLeft]);
  // The timeline opens where Today goes (no animation). The layout is not final at the first model
  // (the host's zoom arrives one effect later, the axis may be replaced), so the position is
  // applied again whenever it changes, until the reader moves the view.
  const [viewSynced, setViewSynced] = useState(false);
  useEffect(() => {
    if (!scrollEl) return;
    const stop = () => {
      handsOff.current = true;
    };
    const events = ["wheel", "pointerdown", "keydown", "touchstart"] as const;
    for (const e of events) scrollEl.addEventListener(e, stop, { passive: true });
    return () => {
      for (const e of events) scrollEl.removeEventListener(e, stop);
    };
  }, [scrollEl]);
  const openAt = model?.state === "ready" && viewSynced && scrollWidth > 0 ? nowLeft() : undefined;
  useLayoutEffect(() => {
    if (!scrollEl || openAt === undefined || handsOff.current) return;
    // Somebody else moved it since (a scrollbar drag, a jump): leave it there.
    if (applied.current !== undefined && scrollEl.scrollLeft !== applied.current) {
      handsOff.current = true;
      return;
    }
    scrollEl.scrollLeft = openAt;
    applied.current = scrollEl.scrollLeft;
  }, [scrollEl, openAt]);
  useLayoutEffect(() => {
    if (pendingScroll.current === undefined || !scrollEl) return;
    scrollEl.scrollLeft = pendingScroll.current;
    pendingScroll.current = undefined;
  }, [dayWidth, scrollEl]);
  useDragPan(scrollEl);
  useEffect(() => {
    if (!scrollEl) return;
    const onWheel = (e: WheelEvent) => {
      const cur = live.current;
      if (!isZoomWheel(e, cur.view.zoomModifier, isMac())) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      const next = wheelZoom(cur.view.zoom, delta);
      applyZoom(next, e.clientX - scrollEl.getBoundingClientRect().left);
    };
    scrollEl.addEventListener("wheel", onWheel, { passive: false });
    return () => scrollEl.removeEventListener("wheel", onWheel);
  }, [scrollEl, applyZoom]);

  const setOption = useCallback((option: TimelineOption) => {
    setView((v) => ({ ...v, [option.name]: option.value }));
    send({ type: "setOption", option });
  }, []);

  // The legend and the options are popovers under the header (PopoverPanel): Escape or a click outside closes them
  // and the focus goes back to their button.
  const legendRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLButtonElement>(null);
  const closePanel = useCallback(() => setPanel(undefined), []);

  const picker = (
    <IterationPicker
      compact
      iterations={iterations}
      open={pickerOpen}
      onOpenChange={(open) => {
        setPickerOpen(open);
        if (open) setPeopleOpen(false);
      }}
      onChoose={(ids) => send({ type: "chooseIterations", ids })}
    />
  );

  const scope = model?.scope ?? "mine";
  // The People picker belongs to Whole team: it closes with it. Opening it tells the host, which
  // reads the members of the teams offered only then.
  useEffect(() => {
    if (scope !== "team") setPeopleOpen(false);
  }, [scope]);
  const changePeopleOpen = useCallback((open: boolean) => {
    setPeopleOpen(open);
    if (open) {
      setPanel(undefined);
      setPickerOpen(false);
      send({ type: "openPeople" });
    }
  }, []);
  const scopeToggle = model && (
    <ScopeToggle
      value={scope}
      disabled={model.scopeDisabled === true}
      disabledReason="Sign in to see the whole team"
      onChange={(next) => send({ type: "setScope", scope: next })}
    />
  );
  const people = model && scope === "team" && (
    <PeoplePicker
      compact
      picker={model.people}
      open={peopleOpen}
      disabled={model.scopeDisabled === true}
      onOpenChange={changePeopleOpen}
      onTogglePerson={(p) =>
        send({
          type: "togglePerson",
          person: { id: p.id, name: p.name, ...(p.uniqueName ? { uniqueName: p.uniqueName } : {}) },
        })
      }
      onToggleTeam={(t) =>
        send({ type: "toggleTeam", team: { id: t.id, name: t.name, projectId: t.projectId } })
      }
      onClear={() => send({ type: "clearPeople" })}
      onRetry={() => send({ type: "retryTeam" })}
    />
  );

  const row = (r: Row) => (
    <TimelineRowItem
      key={r.id}
      row={r}
      density={view.density}
      eventsAlwaysVisible={view.eventsAlwaysVisible}
      dayCount={days}
      flashed={flashed === r.id}
      lit={lit?.has(r.id) === true}
      current={current === r.id}
      litChildren={
        r.children
          ?.filter((c) => lit?.has(c.id))
          .map((c) => c.id)
          .join(" ") || undefined
      }
      currentChild={r.children?.some((c) => c.id === current) ? current : undefined}
      flashedChild={r.children?.some((c) => c.id === flashed) ? flashed : undefined}
      onHoverPr={hoverPr}
      onToggle={toggle}
    />
  );
  const drawSections = (
    sections: Section[],
    onFold: (id: SectionId, folded: boolean) => void,
    person?: string,
  ) =>
    sections.map((s) => (
      <TimelineSection
        key={s.id}
        section={s}
        lit={lit?.has(sectionToken(person, s.id)) === true}
        onFold={(id: SectionId) => onFold(id, !s.folded)}
      >
        <VirtualFlow
          items={s.rows}
          itemKey={(r) => r.id}
          scroller={scrollEl}
          estimate={ROW_ESTIMATE[view.density]}
          render={row}
          contains={rowsHaveOne}
        />
      </TimelineSection>
    ));

  const drawn = state === "ready" || loading;
  return (
    <MenuFlagsContext.Provider value={menuFlags}>
      <div
        ref={screenRef}
        className="tl-screen"
        style={
          {
            "--label-width": `${String(labelWidth)}px`,
            ...(columns ? { "--section-col": `${String(SECTION_COL)}px` } : {}),
          } as CSSProperties
        }
        data-finding={lit ? true : undefined}
        role={loading ? "status" : undefined}
        aria-busy={loading || undefined}
        aria-label={loading ? "Loading the sprint timeline" : undefined}
      >
        <div className="tl-head">
          <TimelineHeader
            picker={picker}
            scope={scopeToggle || undefined}
            people={people || undefined}
            search={
              <>
                <FindBox
                  value={find.typed}
                  onChange={find.setText}
                  onClear={find.clear}
                  onEscape={find.escape}
                  onNext={walk.next}
                  onPrevious={walk.previous}
                  inputRef={find.inputRef}
                  disabled={loading}
                  result={
                    found && { count: found.hits.size, position: walk.position, undrawn: false }
                  }
                />
                <BoardFilter
                  ref={filterRef}
                  properties={filters.properties}
                  filters={find.state.filters}
                  values={filters.values}
                  onChange={find.setFilter}
                  onClear={find.clearFilter}
                  lead={filters.lead}
                  view={filters.view}
                  onViewChange={filters.setView}
                  disabled={loading || filters.properties.length === 0}
                />
              </>
            }
            density={view.density}
            onDensity={(value) => setOption({ name: "density", value })}
            zoom={
              <BoardZoom
                percent={view.zoom}
                atMin={view.zoom <= MIN_ZOOM}
                atMax={view.zoom >= MAX_ZOOM}
                keyName={zoomKeyName(view.zoomModifier, isMac())}
                onZoomOut={() => applyZoom(nextZoomOut(view.zoom))}
                onZoomIn={() => applyZoom(nextZoomIn(view.zoom))}
                onReset={() => applyZoom(DEFAULT_ZOOM)}
              />
            }
            legendOpen={panel === "legend"}
            optionsOpen={panel === "options"}
            legendRef={legendRef}
            optionsRef={optionsRef}
            onLegend={() => setPanel((p) => (p === "legend" ? undefined : "legend"))}
            onOptions={() => setPanel((p) => (p === "options" ? undefined : "options"))}
            onRefresh={() => send({ type: "refresh" })}
            loading={loading}
            refreshing={loading || model?.refreshing === true}
          />
          {/* The last line of the header (062/FR-016). */}
          <div className="tl-chips">
            {filterBoard && (
              <FilterChips
                properties={filters.properties}
                filters={find.state.filters}
                values={filters.values}
                onOpen={filters.setView}
                onRemove={find.clearFilter}
                onClearAll={find.clearFilters}
                filterButton={filterRef}
              />
            )}
          </div>
          <PopoverPanel
            open={panel === "legend"}
            onOpenChange={closePanel}
            anchor={legendRef}
            label="Legend"
            size="legend"
            align="end"
          >
            <TimelineLegend
              {...(model && legendStates(drawnSections(model)).length
                ? { states: legendStates(drawnSections(model)) }
                : {})}
            />
          </PopoverPanel>
          <PopoverPanel
            open={panel === "options"}
            onOpenChange={closePanel}
            anchor={optionsRef}
            label="View options"
            size="options"
            align="end"
          >
            <OptionsPanel
              value={view}
              onChange={(name: ViewOptionName, value: boolean) => setOption({ name, value })}
            />
          </PopoverPanel>
        </div>
        {state === "empty" && (
          <div className="tl-state">
            <ViewState
              kind="noSprint"
              title="Nothing in the current sprint"
              text="Items planned in your sprints show here, on the days of the sprint."
            />
          </div>
        )}
        {state === "noDates" && (
          <div className="tl-state">
            <ViewState
              kind="noSprint"
              title="This sprint has no dates"
              text="The timeline needs the start and finish dates of the sprint. Set them in the team's sprint settings in Azure DevOps."
            />
          </div>
        )}
        {drawn && (
          <div className="tl-view">
            <div className="tl-scroll" ref={setScrollEl}>
              <div
                className="tl-grid"
                style={{
                  ...gridVars(dayWidth, days),
                  ["--axis-height" as string]: `${String(axisHeight)}px`,
                }}
              >
                {axis && scale && (
                  <div className="tl-axis-row" ref={setAxisRow}>
                    <BoardAxis
                      scale={scale}
                      rows={sprintRows}
                      labelWidth={pinnedWidth}
                      {...(todayDay === undefined ? {} : { today: todayDay })}
                      {...(nowX === undefined || nowDay === undefined ? {} : { now: nowDay })}
                      ranges={ranges}
                      rowSlot={(row) =>
                        row.teams.map((team) => <TeamBadge key={team} name={team} size="sm" />)
                      }
                      dateSlot={
                        <BoardCorner
                          canFold={toFold !== undefined}
                          canUnfold={toUnfold !== undefined}
                          canToday={todayDrawn}
                          loading={loading}
                          onFold={() => setLevel(toFold, false)}
                          onUnfold={() => setLevel(toUnfold, true)}
                          onToday={scrollToToday}
                        />
                      }
                    />
                  </div>
                )}
                <div className="tl-body">
                  {scale && (
                    <div className="tl-lines">
                      <BoardGrid
                        scale={scale}
                        rowsBands={sprintBands}
                        bands={gridBands}
                        personDaysOff={mineDaysOff}
                        {...(todayDay === undefined ? {} : { today: todayDay })}
                      />
                      {nowX !== undefined && <BoardNowLine x={nowX} lanes />}
                    </div>
                  )}
                  <div className="tl-rows">
                    {loading || !model ? (
                      <Skeleton />
                    ) : model.scope === "team" && model.personSections.length > 0 ? (
                      <VirtualFlow
                        items={model.personSections}
                        itemKey={(p) => p.id}
                        scroller={scrollEl}
                        estimate={PERSON_ESTIMATE}
                        contains={personHas}
                        render={(p) => (
                          <PersonSection
                            person={p}
                            count={countOf(p.sections)}
                            empty={p.sections.every(
                              (s) => s.id === "waiting" || s.rows.length === 0,
                            )}
                            onFold={(id) => send({ type: "foldPerson", id })}
                            off={model.daysOff.byPerson[p.id] ?? []}
                            bandRuns={axis ? dayOffRuns(axis.days) : []}
                            {...(scale ? { scale } : {})}
                          >
                            {drawSections(
                              p.sections,
                              p.you
                                ? (id) => send({ type: "fold", section: id })
                                : (id, folded) =>
                                    send({
                                      type: "foldPersonSection",
                                      id: p.id,
                                      section: id,
                                      folded,
                                    }),
                              p.id,
                            )}
                          </PersonSection>
                        )}
                      />
                    ) : (
                      drawSections(model.sections, (id) => send({ type: "fold", section: id }))
                    )}
                    {!loading &&
                      model &&
                      branchLanes.map((lane) => (
                        <BranchLane key={lane.id} lane={lane} dayCount={days} />
                      ))}
                  </div>
                </div>
              </div>
            </div>
            {/* Over the scroll area, not in it: the pinned column's edge never moves on screen. */}
            <LabelResizer
              width={pinnedWidth}
              defaultWidth={DEFAULT_LABEL_WIDTH + sectionCol}
              minWidth={MIN_LABEL_WIDTH + sectionCol}
              panelWidth={panelWidth}
              onResize={(width) => setStoredWidth(width - sectionCol)}
              onCommit={(width) => send({ type: "setLabelWidth", width: width - sectionCol })}
            />
          </div>
        )}
        <TimelineFooter
          footer={model?.footer}
          asleepAfterDays={model?.view.asleepAfterDays}
          onJump={jump}
          onRetry={() => send({ type: "retryTeam" })}
        />
      </div>
    </MenuFlagsContext.Provider>
  );
}
