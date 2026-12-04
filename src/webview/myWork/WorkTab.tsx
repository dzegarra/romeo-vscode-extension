import { AnimatePresence } from "motion/react";
import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import {
  Banner,
  Button,
  ClosedRow,
  DensityToggle,
  FilterPanel,
  SearchBox,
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
import { taskTotal } from "../components/WorkItemCard/tasksTip.ts";
import type { UiState } from "./App.tsx";
import { allTasks, isTasksOpen, toggledTasks } from "./taskLists.ts";

// The Work tab (010 T020, T031): a toolbar (search, density, filters) over 004's sprint list.
// The host filters, so the counts and the list agree; the page keeps only UI state (folds,
// selection, density, unfolded cards, the panel and the search text) with setState.

const SEARCH_DEBOUNCE_MS = 150;
const MAX_UNFOLDED = 200;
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

/** The group's working-on cards that stay under a folded header, in the host's order (019 FR-006). */
const keptCards = (g: GroupModel): CardModel[] =>
  (g.keepWhenFolded ?? []).flatMap((id) => {
    const c = g.cards.find((x) => x.id === id) ?? g.closed.find((x) => x.id === id);
    return c ? [c] : [];
  });

/** Cards with a task list (a tasks line with a count), in every group, closed ones too. */
const withTasks = (groups: readonly GroupModel[]): number[] =>
  groups.flatMap((g) =>
    [...g.cards, ...g.closed]
      .filter((c) => taskTotal(c.card?.tasks ?? EMPTY_TASKS) > 0)
      .map((c) => c.id),
  );
const EMPTY_TASKS = { todo: 0, doing: 0, done: 0, prs: 0 };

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
  const tree = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(ui.search ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toolbar = useRef<HTMLDivElement>(null);
  // The sprint headers stick under the toolbar, whose height changes with the filter panel.
  const [toolbarH, setToolbarH] = useState<number | undefined>(undefined);
  const compactMode = ui.density === "compact";
  const unfolded = ui.unfolded ?? [];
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
  // Unfolded cards are kept only while listed, at most 200 (data-model.md SidebarState).
  useEffect(() => {
    if (!ui.unfolded?.length) return;
    const ids = listedIds(groups);
    // Only work item keys: the PRs tab keeps its own `pr:` keys.
    const kept = ui.unfolded
      .filter((k) => !k.startsWith("wi:") || ids.has(Number(k.slice(3))))
      .slice(-MAX_UNFOLDED);
    if (kept.length !== ui.unfolded.length) setUi({ unfolded: kept });
  }, [groups, ui.unfolded, setUi]);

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
  const isCompact = (id: number) => compactMode && !unfolded.includes(cardKey(id));
  const setUnfolded = (id: number, on: boolean) =>
    setUi((u) => {
      const rest = (u.unfolded ?? []).filter((k) => k !== cardKey(id));
      return {
        unfolded: on ? [...rest, cardKey(id)].slice(-MAX_UNFOLDED) : rest,
      };
    });

  const card = (c: CardModel) => (
    <SidebarWorkItemCard
      key={c.id}
      item={c}
      level={3}
      density={isCompact(c.id) ? "compact" : "normal"}
      selected={ui.selected === c.id}
      tasksOpen={isTasksOpen(c.id, ui)}
      onToggleTasks={() => setUi((u) => toggledTasks(u, c.id, !isTasksOpen(c.id, u)))}
      onOpen={() => open(c.id)}
      {...(changedAt.get(c.id) === undefined ? {} : { changedAt: changedAt.get(c.id)! })}
    />
  );

  /** The card element under an event, when the event is on the card itself (not a task row). */
  const cardOf = (target: HTMLElement): HTMLElement | null => {
    const row = target.closest<HTMLElement>('[role="treeitem"]');
    return row?.hasAttribute("data-density") ? row : null;
  };

  /**
   * A click on a row selects it, unless it hit a fold toggle or a button. In the
   * compact density, a click on a compact card unfolds it, and a click on the title line of an
   * unfolded card folds it back (FR-013).
   */
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-toggle], button")) return;
    const c = compactMode ? cardOf(target) : null;
    if (c) {
      const id = Number(c.dataset["id"]);
      if (c.dataset["density"] === "compact") return setUnfolded(id, true);
      if (target.closest("[data-card-head]")) return setUnfolded(id, false);
    }
    // A click selects the row; it does not open the item (the card's buttons, Enter and the menu do).
    const id = Number(target.closest<HTMLElement>("[data-id]")?.dataset["id"]);
    if (id) setUi({ selected: id });
  };

  /** Enter or Space unfolds a compact card; Space folds an unfolded one (FR-013). */
  const onKeyDown = (e: KeyboardEvent) => {
    const c =
      compactMode && (e.key === "Enter" || e.key === " ") ? cardOf(e.target as HTMLElement) : null;
    if (c && c === e.target) {
      const id = Number(c.dataset["id"]);
      if (c.dataset["density"] === "compact") {
        e.preventDefault();
        return setUnfolded(id, true);
      }
      if (e.key === " ") {
        e.preventDefault();
        return setUnfolded(id, false);
      }
    }
    if (tree.current) onTreeKey(e.nativeEvent, tree.current, open);
  };

  const showFilters = () => setUi({ filterPanelOpen: true });
  // A sprint whose cards are all hidden says so itself; the one line below counts the rest.
  const inAllHidden = groups.filter(allHidden).reduce((n, g) => n + (g.hiddenCount ?? 0), 0);
  const otherHidden = work.hiddenByFilters - inAllHidden;
  const taskIds = withTasks(groups);
  const noTasks = taskIds.length === 0;
  const noMatch = text.trim() !== "" && groups.length === 0;
  const alerts = work.alertsBanner;
  const onlyAlerts = work.onlyAlerts === true;
  return (
    <>
      <div ref={toolbar} className="work-toolbar">
        <SearchBox
          value={text}
          {...(work.searchHints ? { placeholders: work.searchHints } : {})}
          noMatch={noMatch}
          onChange={onSearch}
        />
        <DensityToggle
          value={ui.density ?? "normal"}
          onChange={(density) => setUi({ density, unfolded: [] })}
        />
        <div className="work-toolbar__tasks">
          <Button
            variant="icon"
            icon="unfold-level"
            label="Expand all tasks"
            disabled={noTasks}
            onClick={() => setUi(allTasks(taskIds, true))}
          />
          <Button
            variant="icon"
            icon="fold-level"
            label="Collapse all tasks"
            disabled={noTasks}
            onClick={() => setUi(allTasks(taskIds, false))}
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
        <SprintTree>
          {groups.map((g) => {
            const sprint = sprintOf(g);
            return (
              <SprintGroup
                key={g.key}
                {...g.header}
                {...(sprint ? { sprint } : {})}
                {...(allHidden(g) ? { allHidden: true, hiddenByFilters: g.hiddenCount ?? 0 } : {})}
                onShowHidden={showFilters}
                {...(toolbarH === undefined ? {} : { stickyTop: toolbarH })}
                {...(g.keepWhenFolded?.length ? { kept: keptCards(g).map(card) } : {})}
                collapsed={folded(`group:${g.key}`, false)}
                onToggle={toggle(`group:${g.key}`, false)}
              >
                {g.cards.map(card)}
                <AnimatePresence initial={false}>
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
              </SprintGroup>
            );
          })}
        </SprintTree>
      </div>
      {otherHidden > 0 ? (
        <Button variant="ghost" block onClick={showFilters}>
          {`${otherHidden} hidden by filters`}
        </Button>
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
