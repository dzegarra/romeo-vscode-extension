import type { GroupModel, SidebarViewModel } from "../../webview/protocol";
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
  const tabs = buildTabs({
    workCount: cardCount(base.groups),
    pullRequests: input.pullRequests ?? NO_PULL_REQUEST_FACTS,
    reviews: input.reviews ?? NO_REVIEW_FACTS,
  });
  return {
    ...(base.viewState ? { viewState: base.viewState } : {}),
    ...(base.banner ? { banner: base.banner } : {}),
    ...(strip ? { strip } : {}),
    tabs,
    work: { groups: base.groups, hiddenByFilters: 0 },
    ...(base.itemUrl ? { itemUrl: base.itemUrl } : {}),
  };
}
