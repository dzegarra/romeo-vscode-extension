import { AnimatePresence } from "motion/react";
import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import {
  Button,
  ClosedRow,
  DensityToggle,
  FilterPanel,
  SearchBox,
  SprintGroup,
  SprintTree,
  StatusSection,
  WorkItemCard,
  type FilterGroup,
  type FilterGroupId,
} from "../components/index.ts";
import type { CardModel, FilterSet, GroupModel, SidebarViewModel } from "../protocol.ts";
import { flashItem } from "../flash.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import type { MenuFlagsMap } from "../menuFlagsMessage.ts";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";
import { post } from "../vscode.ts";
import type { UiState } from "./App.tsx";

// The Work tab (010 T020, T031): a toolbar (search, density, filters) over 004's sprint list.
// The host filters, so the counts and the list agree; the page keeps only UI state (folds,
// selection, density, unfolded cards, the panel and the search text) with setState.

const SEARCH_DEBOUNCE_MS = 150;
const MAX_UNFOLDED = 200;
const GROUP_TITLES: Record<FilterGroupId, string> = {
  type: "Type",
  category: "State",
  prStatus: "Pull request",
};
const FILTER_KEYS: Record<FilterGroupId, keyof FilterSet> = {
  type: "hiddenTypes",
  category: "hiddenCategories",
  prStatus: "hiddenPrStatuses",
};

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
}

/** The filter set with one value shown or hidden. */
export function toggleFilter(f: FilterSet, group: FilterGroupId, value: string): FilterSet {
  const key = FILTER_KEYS[group];
  const list = f[key] as string[];
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  return { ...f, [key]: next };
}

const listedIds = (groups: readonly GroupModel[]): Set<number> =>
  new Set(
    groups.flatMap((g) => [...g.sections.flatMap((s) => s.cards), ...g.closed]).map((c) => c.id),
  );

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
    for (const c of [...g.sections.flatMap((s) => s.cards), ...g.closed]) {
      if (c.rev === undefined) continue;
      const before = revs.current.get(c.id);
      if (before !== undefined && before !== c.rev) stamps.current.set(c.id, ++clock.current);
      revs.current.set(c.id, c.rev);
    }
  return stamps.current;
}

export function WorkTab({ work, ui, setUi, open, menuFlags, flashId, onFlashed }: WorkTabProps) {
  const { groups } = work;
  const tree = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(ui.search ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const compactMode = ui.density === "compact";
  const unfolded = ui.unfolded ?? [];
  const changedAt = useChangedAt(groups);

  useEffect(() => {
    if (!tree.current) return;
    ensureTabStop(tree.current);
    markMenuTargets(tree.current, menuFlags);
  });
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
    ? (["type", "category", "prStatus"] as const).flatMap((id) => {
        const values = filters.groups[id];
        return values ? [{ id, title: GROUP_TITLES[id], values }] : [];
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

  const card = ({ rev: _rev, ...c }: CardModel, level: number) => {
    const key = `card:${c.id}`;
    const stamp = changedAt.get(c.id);
    const expanded = ui.folds[key] === undefined ? undefined : !ui.folds[key];
    return (
      <WorkItemCard
        key={c.id}
        {...c}
        {...(stamp === undefined ? {} : { changedAt: stamp })}
        level={level}
        density={isCompact(c.id) ? "compact" : "normal"}
        {...(expanded === undefined ? {} : { expanded })}
        selected={ui.selected === c.id}
        onToggle={() => {
          const allDone = (c.tasks ?? []).every(
            (t) => t.state.category === "Completed" || t.state.category === "Removed",
          );
          toggle(key, allDone)();
        }}
        onOpen={() => open(c.id)}
        onOpenDetails={(id) => post({ type: "openDetails", id })}
        onCopyLink={() => post({ type: "copyLink", id: c.id })}
        onSelectId={(id) => {
          // Listed: go there and select it; not listed: open it (Marker ids).
          if (flashItem(id)) setUi({ selected: id });
          else open(id);
        }}
      />
    );
  };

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

  const noMatch = text.trim() !== "" && groups.length === 0;
  return (
    <>
      <div className="work-toolbar">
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
        {filters ? (
          <FilterPanel
            open={ui.filterPanelOpen ?? false}
            groups={panelGroups}
            hiddenInUse={filters.hiddenInUse}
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
      <div
        ref={tree}
        data-vscode-context={JSON.stringify(NO_TARGET)}
        onKeyDown={onKeyDown}
        onClick={onClick}
      >
        <SprintTree>
          {groups.map((g) => (
            <SprintGroup
              key={g.key}
              {...g.header}
              collapsed={folded(`group:${g.key}`, false)}
              onToggle={toggle(`group:${g.key}`, false)}
            >
              <AnimatePresence initial={false}>
                {g.sections.map((s) => {
                  const k = `section:${g.key}:${s.category}`;
                  return (
                    <StatusSection
                      key={s.category}
                      category={s.category}
                      count={s.cards.length}
                      expanded={!folded(k, false)}
                      onToggle={toggle(k, false)}
                    >
                      {s.cards.map((c) => card(c, 3))}
                    </StatusSection>
                  );
                })}
              </AnimatePresence>
              <AnimatePresence initial={false}>
                {g.closed.length > 0 ? (
                  <ClosedRow
                    count={g.closed.length}
                    expanded={!folded(`closed:${g.key}`, true)}
                    onToggle={toggle(`closed:${g.key}`, true)}
                  >
                    {g.closed.map((c) => card(c, 3))}
                  </ClosedRow>
                ) : null}
              </AnimatePresence>
            </SprintGroup>
          ))}
        </SprintTree>
      </div>
      {work.hiddenByFilters > 0 ? (
        <Button variant="ghost" block onClick={() => setUi({ filterPanelOpen: true })}>
          {`${work.hiddenByFilters} hidden by filters`}
        </Button>
      ) : null}
    </>
  );
}

/**
 * The folds to open so that a work item is drawn: its group, its section or closed fold, and its
 * card when it is a task row inside one (010 reveal, research R8). Undefined when it is not listed.
 */
export function unfoldFor(
  groups: readonly GroupModel[],
  id: number,
): Record<string, boolean> | undefined {
  for (const g of groups) {
    const hit = (c: CardModel) => c.id === id || (c.tasks ?? []).some((t) => t.id === id);
    const cardFolds = (c: CardModel) => (c.id === id ? {} : { [`card:${c.id}`]: false });
    for (const s of g.sections) {
      const c = s.cards.find(hit);
      if (c)
        return {
          [`group:${g.key}`]: false,
          [`section:${g.key}:${s.category}`]: false,
          ...cardFolds(c),
        };
    }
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
