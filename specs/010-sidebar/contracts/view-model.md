# Contract: the sidebar view model and messages

It extends `src/webview/protocol.ts` (004 T014). The host builds the view model with `core/sidebar/viewModel.ts` and posts it as `state`. The page draws it and keeps the UI state of [data-model.md](../data-model.md) (SidebarState). The page computes nothing about Azure DevOps: filtering runs in the host, because the filter choices are per project and the counts must agree with the queue.

## Host → page

```ts
type HostMessage = { type: "state"; model: SidebarViewModel } | { type: "reveal"; id: number }; // research R8

interface SidebarViewModel {
  viewState?: ViewStateModel; // 004: connection and empty states, the whole view
  banner?: BannerModel; // 004/006: throttled, stale
  strip?: SprintStripModel | { skeleton: true }; // absent: no strip (story 1.5)
  tabs: {
    now: TabCount; // absent number = no count (FR-003)
    work: TabCount;
    prs: TabCount & { reviews?: number; mine?: number };
  };
  now: {
    queue: NeedsYouEntryModel[]; // compact cards, plus the clean row
    missing: ("reviews" | "pullRequests" | "branches")[];
    workingOn: CardModel[]; // normal cards, with track
  };
  work: {
    groups: GroupModel[]; // 004's groups after the filters (FR-010)
    filters: FilterPanelModel; // values present, hidden values, badge count
    hiddenByFilters: number; // the note at the end of the list (story 4.7)
  };
  prs: {
    reviews: SectionModel<PullRequestCardModel> | { failed: string };
    mine: SectionModel<PullRequestCardModel> | { failed: string };
  };
  itemUrl?: string; // 004/FR-012
}

interface TabCount {
  count?: number;
  highlight: boolean;
  /** Accessible name in words ("Now, 3 need you"), FR-014. */
  label: string;
}
```

`CardModel` is 004's card data with three new fields: `track?: TrackModel`, `workingOn?: "here" | "worktree"` and `key`. `TrackModel` is the Track of the data model, with texts for the tooltip and the accessible name of every station. Slice A sends the Now and PRs tabs as `undefined` until slice B, and the page then draws the Work tab alone.

## Page → host

The messages of 004 stay. New ones:

```ts
type PageMessage =
  | /* 004 */ { type: "ready" }
  | { type: "open"; id: number }
  | { type: "copyLink"; id: number }
  | { type: "refresh" }
  | { type: "command"; command: string }
  | { type: "setSearch"; text: string } // debounced 150 ms by the page
  | { type: "setFilters"; filters: FilterSet } // host stores them (research R7)
  | { type: "resetFilters"; clearSearch: boolean } // Reset to default / Show all
  | { type: "openPullRequest"; key: string } // the browser, until 008's details exist
  | { type: "openCleanup" }; // 007 story 4's command
```

The host validates every message (004 T014). A `setFilters` with a value the list does not contain is kept, since it may come back after a refresh, but it does not count in the badge. `PAGE_COMMANDS` gains `romeo-azdo.sidebar.revealWorkItem`.

## Context menu

The cards keep VS Code's context menu through `data-vscode-context` (004). Pull request cards get `webviewSection: "pullRequest"` with Copy link and Open in browser. The actions of 007–009 are added there by those specs.
