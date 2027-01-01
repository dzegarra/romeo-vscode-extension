import { AnimatePresence } from "motion/react-sync";
import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Banner,
  Button,
  ClosedRow,
  FilterPanel,
  SearchField,
  SearchMatches,
  SprintGroup,
  SprintTree,
  type FilterGroup,
  type FilterGroupId,
  type FilterValue,
  type OpenGroupChoice,
} from "../components/index.ts";
import type {
  CardModel,
  FilterSet,
  FilterValueModel,
  GroupModel,
  SidebarViewModel,
} from "../protocol.ts";
import { SidebarWorkItemCard } from "./SidebarCards.tsx";
import { flashItem } from "../flash.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import type { MenuFlagsMap } from "../menuFlagsMessage.ts";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";
import { post } from "../vscode.ts";
import { RenderCount } from "../pageStore.ts";
import type { UiState } from "./App.tsx";
import { isTasksOpen, toggledTasks } from "./taskLists.ts";
import {
  applyLevel,
  type Dir,
  type FoldInput,
  type Level,
  levelLabel,
  nextCollapse,
  nextExpand,
} from "./foldLevels.ts";

// The Work tab (010 T020, T031): a toolbar (search, fold levels, filters) over 004's sprint list.
// The host filters, so the counts and the list agree; the page keeps only UI state (folds,
// selection, compact cards, the panel and the search text) with setState.

const SEARCH_DEBOUNCE_MS = 150;
const FILTER_KEYS: Record<FilterGroupId, keyof FilterSet> = {
  type: "hiddenTypes",
  state: "hiddenStates",
  prStatus: "hiddenPrStatuses",
  priority: "hiddenPriorities",
  waiting: "hiddenWaiting",
  duplicates: "hiddenDuplicates",
};
const PANEL_GROUPS: readonly FilterGroupId[] = [
  "type",
  "state",
  "prStatus",
  "priority",
  "waiting",
  "duplicates",
];

/** The glyph and colour of a pull request chip state (018 FR-003); "No PR" has a hollow dot. */
const PR_CHIPS: Record<string, Pick<FilterValue, "glyph" | "color">> = {
  draft: { glyph: "git-pr-draft", color: "var(--fg-muted)" },
  inReview: { glyph: "git-pr", color: "var(--link)" },
  ciFailed: { glyph: "circle-x", color: "var(--danger)" },
  ready: { glyph: "circle-check", color: "var(--success)" },
  completed: { glyph: "git-merge", color: "var(--success)" },
};
/** Waiting values: `open` has open predecessors, `none` has none open. */
const WAITING_COLORS: Record<string, string> = {
  open: "var(--warning)",
  none: "var(--success)",
};

/** Priority swatches as the cards' badge: P1 red, P2 amber, the rest muted, None a hollow outline. */
function priorityColor(value: string): string {
  return value === "1" ? "var(--danger)" : value === "2" ? "var(--warning)" : "var(--fg-muted)";
}

/** A host filter value as the panel draws it: the host's data, plus the marker of its group. */
function chipOf(group: FilterGroupId, v: FilterValueModel): FilterValue {
  const extra: Partial<Pick<FilterValue, "glyph" | "color">> =
    group === "prStatus"
      ? (PR_CHIPS[v.value] ?? {})
      : group === "waiting" && WAITING_COLORS[v.value]
        ? { color: WAITING_COLORS[v.value]! }
        : group === "priority"
          ? { color: v.hollow ? "var(--fg-subtle)" : priorityColor(v.value) }
          : {};
  return {
    value: v.value,
    label: v.label,
    hidden: v.hidden,
    ...(v.color ? { color: v.color } : {}),
    ...(v.icon ? { icon: v.icon } : {}),
    ...(v.count === undefined ? {} : { count: v.count }),
    ...(v.hollow ? { hollow: true } : {}),
    ...(v.notInProcess ? { notInProcess: true } : {}),
    ...extra,
  };
}

/** The whole sprint's counts as the header's bar takes them (019 FR-014). */
function sprintOf(g: GroupModel): { done: number; inProgress: number; total: number } | undefined {
  const c = g.sprintCounts;
  if (!c) return undefined;
  const n = (k: keyof typeof c.byCategory) => c.byCategory[k] ?? 0;
  return {
    done: n("Completed") + n("Removed"),
    inProgress: n("InProgress") + n("Resolved"),
    total: c.total,
  };
}

/** The key of a card in `unfolded` (data-model.md SidebarState). */
export const cardKey = (id: number) => `wi:${id}`;

export interface WorkTabProps {
  work: SidebarViewModel["work"];
  ui: UiState;
  setUi: (change: Partial<UiState> | ((u: UiState) => Partial<UiState>)) => void;
  open: (id: number) => void;
  /** What the host knows of each target (`menuFlags`, 017). */
  menuFlags?: MenuFlagsMap;
  /** A revealed item to scroll to and flash once it is drawn (research R8). */
  flashId?: number;
  onFlashed?: () => void;
  /** The open filter group, kept by the page (not in `ui`: it is not saved). */
  openGroup?: OpenGroupChoice;
  onOpenGroup?: (choice: OpenGroupChoice) => void;
}

/** The filter set with one value shown or hidden. */
export function toggleFilter(f: FilterSet, group: FilterGroupId, value: string): FilterSet {
  const key = FILTER_KEYS[group];
  const list = f[key] as string[];
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  return { ...f, [key]: next };
}

/** Every card of the sprint is hidden by the filters (019 FR-010). */
const allHidden = (g: GroupModel): boolean =>
  g.cards.length === 0 && g.closed.length === 0 && (g.hiddenCount ?? 0) > 0;

const listedIds = (groups: readonly GroupModel[]): Set<number> =>
  new Set(groups.flatMap((g) => [...g.cards, ...g.closed]).map((c) => c.id));

/**
 * The cards a refresh changed (004/FR-021): by id and revision, against the last model drawn. The
 * first model, an identical one and a card seen for the first time give nothing, so nothing
 * animates. Each changed card gets a new stamp, which the card turns into one flash.
 */
function useChangedAt(groups: readonly GroupModel[]): ReadonlyMap<number, number> {
  const revs = useRef(new Map<number, number>());
  const stamps = useRef(new Map<number, number>());
  const clock = useRef(0);
  for (const g of groups)
    for (const c of [...g.cards, ...g.closed]) {
      if (c.rev === undefined) continue;
      const before = revs.current.get(c.id);
      if (before !== undefined && before !== c.rev) stamps.current.set(c.id, ++clock.current);
      revs.current.set(c.id, c.rev);
    }
  return stamps.current;
}

interface WorkCardRowProps {
  c: CardModel;
  compact: boolean;
  selected: boolean;
  tasksOpen: boolean;
  changedAt: number | undefined;
  open: (id: number) => void;
  setUi: WorkTabProps["setUi"];
}

/** One card of the tab; every prop is a value or a stable function, so only a changed card redraws. */
const WorkCardRow = memo(function WorkCardRow({
  c,
  compact,
  selected,
  tasksOpen,
  changedAt,
  open,
  setUi,
}: WorkCardRowProps) {
  const { id } = c;
  const onToggleTasks = useCallback(
    () => setUi((u) => toggledTasks(u, id, !isTasksOpen(id, u))),
    [setUi, id],
  );
  const onOpen = useCallback(() => open(id), [open, id]);
  return (
    // Inside the memo: a Profiler re-created by a re-rendering parent fires even when its child bails out.
    <RenderCount id="WorkCard">
      <SidebarWorkItemCard
        item={c}
        level={3}
        density={compact ? "compact" : "normal"}
        selected={selected}
        tasksOpen={tasksOpen}
        onToggleTasks={onToggleTasks}
        onOpen={onOpen}
        {...(changedAt === undefined ? {} : { changedAt })}
      />
    </RenderCount>
  );
});

/** The search left no card: said in the field. With cards, the list shows what it found. */
const NO_MATCH = { count: 0, position: 0, undrawn: false };

export function WorkTab({
  work,
  ui,
  setUi,
  open,
  menuFlags,
  flashId,
  onFlashed,
  openGroup,
  onOpenGroup,
}: WorkTabProps) {
  const { groups } = work;
  const ungrouped = work.ungrouped === true;
  const tree = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(ui.search ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toolbar = useRef<HTMLDivElement>(null);
  // The sprint headers stick under the toolbar, whose height changes with the filter panel.
  const [toolbarH, setToolbarH] = useState<number | undefined>(undefined);
  const compact = ui.compact ?? [];
  const changedAt = useChangedAt(groups);

  useEffect(() => {
    if (!tree.current) return;
    ensureTabStop(tree.current);
    markMenuTargets(tree.current, menuFlags);
  });
  useEffect(() => {
    const el = toolbar.current;
    if (!el) return;
    const measure = () => setToolbarH(el.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (flashId !== undefined && tree.current && flashItem(flashId, tree.current)) onFlashed?.();
  }, [flashId, groups, ui, onFlashed]);
  // The host keeps the search in memory only: after a reload, the page gives it back.
  useEffect(() => {
    if (ui.search) post({ type: "setSearch", text: ui.search });
    return () => clearTimeout(timer.current);
  }, []);
  // Compact cards are kept only while listed; `unfolded` only holds the PRs tab's `pr:` keys.
  useEffect(() => {
    const ids = listedIds(groups);
    const kept = (ui.compact ?? []).filter((id) => ids.has(id));
    const keys = (ui.unfolded ?? []).filter((k) => k.startsWith("pr:"));
    const patch: Partial<UiState> = {};
    if (ui.compact && kept.length !== ui.compact.length) patch.compact = kept;
    if (ui.unfolded && keys.length !== ui.unfolded.length) patch.unfolded = keys;
    if (Object.keys(patch).length > 0) setUi(patch);
  }, [groups, ui.compact, ui.unfolded, setUi]);
  // One time: a saved density "compact" (before 031) becomes one compact card per listed card,
  // except those the person had unfolded.
  useEffect(() => {
    const legacy = ui as { density?: string };
    if (legacy.density === undefined || groups.length === 0) return;
    if (legacy.density === "compact") {
      const open = new Set(ui.unfolded ?? []);
      const ids = [...listedIds(groups)].filter((id) => !open.has(cardKey(id)));
      setUi({
        compact: ids,
        unfolded: (ui.unfolded ?? []).filter((k) => !k.startsWith("wi:")),
        density: undefined,
      } as Partial<UiState>);
    } else setUi({ density: undefined } as Partial<UiState>);
  }, [groups, ui, setUi]);

  const onSearch = (value: string) => {
    setText(value);
    setUi({ search: value });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => post({ type: "setSearch", text: value }), SEARCH_DEBOUNCE_MS);
  };
  const filters = work.filters;
  const panelGroups: FilterGroup[] = filters
    ? PANEL_GROUPS.flatMap((id) => {
        const values = filters.groups[id];
        return values ? [{ id, values: values.map((v) => chipOf(id, v)) }] : [];
      })
    : [];

  const folded = (key: string, byDefault: boolean) => ui.folds[key] ?? byDefault;
  const toggle = (key: string, byDefault: boolean) => () =>
    setUi((u) => ({
      folds: { ...u.folds, [key]: !(u.folds[key] ?? byDefault) },
    }));
  const isCompact = (id: number) => compact.includes(id);
  const setCompact = (id: number, on: boolean) =>
    setUi((u) => {
      const rest = (u.compact ?? []).filter((x) => x !== id);
      return { compact: on ? [...rest, id] : rest };
    });

  const card = (c: CardModel) => (
    <WorkCardRow
      key={c.id}
      c={c}
      compact={isCompact(c.id)}
      selected={ui.selected === c.id}
      tasksOpen={isTasksOpen(c.id, ui)}
      changedAt={changedAt.get(c.id)}
      open={open}
      setUi={setUi}
    />
  );

  /** A group's open cards and its closed fold. */
  const cardsOf = (g: GroupModel) => (
    <>
      {g.cards.map(card)}
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {g.closed.length > 0 ? (
          <ClosedRow
            count={g.closed.length}
            expanded={!folded(`closed:${g.key}`, true)}
            onToggle={toggle(`closed:${g.key}`, true)}
          >
            {g.closed.map(card)}
          </ClosedRow>
        ) : null}
      </AnimatePresence>
    </>
  );

  /** The card element under an event, when the event is on the card itself (not a task row). */
  const cardOf = (target: HTMLElement): HTMLElement | null => {
    const row = target.closest<HTMLElement>('[role="treeitem"]');
    return row?.hasAttribute("data-density") ? row : null;
  };

  /**
   * A click on a row selects it, unless it hit a fold toggle or a button. A click on a compact
   * card unfolds it, and a click on the title line of a normal card folds it (010 FR-013).
   */
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-toggle], button")) return;
    const c = cardOf(target);
    if (c) {
      const id = Number(c.dataset["id"]);
      if (c.dataset["density"] === "compact") return setCompact(id, false);
      if (target.closest("[data-card-head]")) return setCompact(id, true);
    }
    // A click selects the row; it does not open the item (the card's buttons, Enter and the menu do).
    const id = Number(target.closest<HTMLElement>("[data-id]")?.dataset["id"]);
    if (id) setUi({ selected: id });
  };

  /** Enter or Space unfolds a compact card; Space folds a normal one (FR-013). */
  const onKeyDown = (e: KeyboardEvent) => {
    const c = e.key === "Enter" || e.key === " " ? cardOf(e.target as HTMLElement) : null;
    if (c && c === e.target) {
      const id = Number(c.dataset["id"]);
      if (c.dataset["density"] === "compact") {
        e.preventDefault();
        return setCompact(id, false);
      }
      if (e.key === " ") {
        e.preventDefault();
        return setCompact(id, true);
      }
    }
    if (tree.current) onTreeKey(e.nativeEvent, tree.current, open);
  };

  const showFilters = () => setUi({ filterPanelOpen: true });
  // A sprint whose cards are all hidden says so itself; the one line below counts the rest.
  const inAllHidden = ungrouped
    ? 0
    : groups.filter(allHidden).reduce((n, g) => n + (g.hiddenCount ?? 0), 0);
  const otherHidden = work.hiddenByFilters - inAllHidden;
  const fold: FoldInput = {
    groups,
    folds: ui.folds,
    compact,
    ...(ui.tasksOpen ? { tasksOpen: ui.tasksOpen } : {}),
    ...(ui.tasksClosed ? { tasksClosed: ui.tasksClosed } : {}),
    ...(ungrouped ? { ungrouped: true } : {}),
  };
  const collapseLevel = nextCollapse(fold);
  const expandLevel = nextExpand(fold);
  const press = (dir: Dir, level: Level | null) => () => {
    if (level) setUi(applyLevel(level, dir, fold));
  };
  const noMatch = text.trim() !== "" && groups.length === 0;
  const alerts = work.alertsBanner;
  const onlyAlerts = work.onlyAlerts === true;
  return (
    <>
      <div ref={toolbar} className="work-toolbar">
        <SearchField
          compact
          className="flex-1"
          label="Search work items by id, title or branch"
          placeholder={work.searchHints ?? []}
          value={text}
          onValueChange={onSearch}
          end={<SearchMatches result={noMatch ? NO_MATCH : undefined} />}
        />
        <div className="work-toolbar__levels">
          <Button
            variant="icon"
            compact
            icon="fold-level"
            label={levelLabel("collapse", collapseLevel)}
            disabled={collapseLevel === null}
            onClick={press("collapse", collapseLevel)}
          />
          <Button
            variant="icon"
            compact
            icon="unfold-level"
            label={levelLabel("expand", expandLevel)}
            disabled={expandLevel === null}
            onClick={press("expand", expandLevel)}
          />
        </div>
        {filters ? (
          <FilterPanel
            open={ui.filterPanelOpen ?? false}
            groups={panelGroups}
            hiddenInUse={filters.hiddenInUse}
            {...(openGroup === undefined ? {} : { openGroup })}
            {...(onOpenGroup ? { onOpenGroup } : {})}
            onToggleOpen={() => setUi((u) => ({ filterPanelOpen: !u.filterPanelOpen }))}
            onToggleValue={(group, value) =>
              post({
                type: "setFilters",
                filters: toggleFilter(filters.filters, group, value),
              })
            }
            onReset={() => post({ type: "resetFilters", clearSearch: false })}
            onShowAll={() => {
              clearTimeout(timer.current);
              setText("");
              setUi({ search: "" });
              post({ type: "resetFilters", clearSearch: true });
            }}
          />
        ) : null}
      </div>
      {alerts || onlyAlerts ? (
        <div className="work-alerts">
          <Banner
            kind="alerts"
            resolved={(alerts?.shown ?? 0) === 0}
            title={
              (alerts?.shown ?? 0) === 0
                ? "No work items need attention"
                : `${alerts!.shown} work ${alerts!.shown === 1 ? "item needs" : "items need"} attention`
            }
            {...(alerts?.snoozed ? { snoozed: alerts.snoozed } : {})}
            text={alerts && alerts.hidden > 0 ? `(${alerts.hidden} hidden by filters)` : ""}
            actionLabel={onlyAlerts ? "Show all" : "Show only these"}
            onAction={() => post({ type: "showOnlyAlerts", on: !onlyAlerts })}
          />
        </div>
      ) : null}
      <div
        ref={tree}
        data-vscode-context={JSON.stringify(NO_TARGET)}
        onKeyDown={onKeyDown}
        onClick={onClick}
      >
        {ungrouped ? (
          <ul className="work-flat" role="tree" aria-label="My sprint work">
            {groups.map((g) => (
              <Fragment key={g.key}>{cardsOf(g)}</Fragment>
            ))}
          </ul>
        ) : (
          <SprintTree>
            {groups.map((g) => {
              const sprint = sprintOf(g);
              return (
                <SprintGroup
                  key={g.key}
                  {...g.header}
                  {...(sprint ? { sprint } : {})}
                  {...(allHidden(g)
                    ? { allHidden: true, hiddenByFilters: g.hiddenCount ?? 0 }
                    : {})}
                  onShowHidden={showFilters}
                  {...(toolbarH === undefined ? {} : { stickyTop: toolbarH })}
                  collapsed={folded(`group:${g.key}`, false)}
                  onToggle={toggle(`group:${g.key}`, false)}
                >
                  {cardsOf(g)}
                </SprintGroup>
              );
            })}
          </SprintTree>
        )}
      </div>
      {otherHidden > 0 ? (
        <div className="work-hidden">
          <Button variant="ghost" block onClick={showFilters}>
            {`${otherHidden} hidden by filters`}
          </Button>
        </div>
      ) : null}
    </>
  );
}

/**
 * The folds to open so that a work item is drawn: its group, its closed fold, and its
 * card when it is a task row inside one (010 reveal, research R8). Undefined when it is not listed.
 */
export function unfoldFor(
  groups: readonly GroupModel[],
  id: number,
): Record<string, boolean> | undefined {
  for (const g of groups) {
    const hit = (c: CardModel) => c.id === id || (c.tasks ?? []).some((t) => t.id === id);
    const cardFolds = (c: CardModel) => (c.id === id ? {} : { [`card:${c.id}`]: false });
    const open = g.cards.find(hit);
    if (open) return { [`group:${g.key}`]: false, ...cardFolds(open) };
    const c = g.closed.find(hit);
    if (c)
      return {
        [`group:${g.key}`]: false,
        [`closed:${g.key}`]: false,
        ...cardFolds(c),
      };
  }
  return undefined;
}
