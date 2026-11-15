import {
  NO_FILTERS,
  type FilterSet,
  type GroupModel,
  type SidebarViewModel,
} from "../../webview/protocol";
import { applyFilters, searchHints } from "./filters";
import { buildViewModel, type ViewModelInput } from "../myWork/viewModel";
import {
  NO_PULL_REQUEST_FACTS,
  NO_REVIEW_FACTS,
  type PullRequestFacts,
  type ReviewFacts,
} from "./inputs";
import { buildStrip } from "./strip";
import { buildTabs } from "./tabs";

// The sidebar's view model (010, contracts/view-model.md): 004's list as the Work tab, under the
// sprint strip and the tabs. Slice A: Now and PRs stay undefined until 007–009 give their facts,
// and the page then draws the Work tab alone.

export interface SidebarInput extends ViewModelInput {
  /** 008's facts; unknown until 008 exists. */
  pullRequests?: PullRequestFacts;
  /** 009's facts; unknown until 009 exists. */
  reviews?: ReviewFacts;
  /** The filter choices of the project (default: nothing hidden). */
  filters?: FilterSet;
  search?: string;
  /** A revealed item passes every filter until the next filter change. */
  revealId?: number;
}

/**
 * 004's groups with only the passing cards. A group or section that the search or the filters
 * emptied is not drawn (FR-010); a sprint that had no card keeps its group, as in 004.
 */
export function pruneGroups(
  groups: readonly GroupModel[],
  passing: ReadonlySet<number>,
): GroupModel[] {
  const out: GroupModel[] = [];
  for (const g of groups) {
    const before = g.closed.length + g.sections.reduce((n, s) => n + s.cards.length, 0);
    const sections = g.sections
      .map((s) => ({ ...s, cards: s.cards.filter((c) => passing.has(c.id)) }))
      .filter((s) => s.cards.length > 0);
    const closed = g.closed.filter((c) => passing.has(c.id));
    if (before > 0 && sections.length === 0 && closed.length === 0) continue;
    out.push({ ...g, sections, closed });
  }
  return out;
}

/** The cards a Work tab lists: every section and closed fold of every group. */
export const cardCount = (groups: readonly GroupModel[]): number =>
  groups.reduce(
    (n, g) => n + g.closed.length + g.sections.reduce((m, s) => m + s.cards.length, 0),
    0,
  );

export function buildSidebarViewModel(input: SidebarInput): SidebarViewModel {
  const base = buildViewModel(input);
  const { list } = input;
  const strip =
    input.connection.kind !== "ready"
      ? undefined
      : list.kind === "ready"
        ? buildStrip({ groups: list.data.groups, today: input.today })
        : list.kind === "loading" || list.kind === "idle"
          ? buildStrip({ groups: [], today: input.today, loading: true })
          : undefined;
  const filtered =
    list.kind === "ready" && input.connection.kind === "ready"
      ? applyFilters({
          list: list.data.list,
          process: list.data.process,
          filters: input.filters ?? NO_FILTERS,
          search: input.search ?? "",
          ...(input.revealId !== undefined ? { revealId: input.revealId } : {}),
        })
      : undefined;
  const groups = filtered ? pruneGroups(base.groups, filtered.passing) : base.groups;
  const tabs = buildTabs({
    workCount: cardCount(groups),
    pullRequests: input.pullRequests ?? NO_PULL_REQUEST_FACTS,
    reviews: input.reviews ?? NO_REVIEW_FACTS,
  });
  return {
    ...(base.viewState ? { viewState: base.viewState } : {}),
    ...(base.banner ? { banner: base.banner } : {}),
    ...(strip ? { strip } : {}),
    tabs,
    work: {
      groups,
      ...(filtered ? { filters: filtered.panel } : {}),
      ...(list.kind === "ready" ? { searchHints: searchHints(list.data.list) } : {}),
      hiddenByFilters: filtered?.hiddenByFilters ?? 0,
    },
    ...(base.itemUrl ? { itemUrl: base.itemUrl } : {}),
  };
}
