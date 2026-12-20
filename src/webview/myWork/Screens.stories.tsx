import type { Meta, StoryObj } from "@storybook/react-vite";
import { designCardOf } from "./prCardDesign.ts";
import { useEffect, useState } from "react";
import { expect } from "storybook/test";
import "./page.css";
import { PHASES } from "../components/PhaseTimeline/phasesFixture.ts";
import {
  AGILE,
  AGILE_PRS,
  BANNERS,
  COMPLETED_PR,
  CUSTOM,
  CUSTOM_PRS,
  SCRUM,
  SCRUM_PRS,
  filterGroups,
  WORKING_ON,
  searchHints,
  withTrack,
  workTabs,
  type PrCard,
  type Project,
  type ProjectPrs,
} from "../../../design/data.ts";
import { SECTION_ORDER } from "../../core/myWork/sectionOrder.ts";
import type {
  CardModel,
  FilterPanelModel,
  FilterValueModel,
  GroupModel,
  MissingSource,
  NeedsYouEntryModel,
  PullRequestCardModel,
  SidebarViewModel,
} from "../protocol.ts";
import { NO_FILTERS } from "../protocol.ts";
import type { Category } from "../components/types.ts";
import { App, type UiState } from "./App.tsx";
import type { BranchAreaView } from "../../core/branches/branchArea.ts";
import { stacked } from "../components/BranchStatus/fixtures.ts";

// Screens: the real sidebar page (App), fed a view model built from the recorded design data
// (design/data.ts), at the widths of a sidebar. This is where a page is reviewed: what is drawn
// here is what ships. Use the theme switch of the toolbar for dark, light and high contrast.

interface ScreenProps {
  model: SidebarViewModel;
  /** The page's saved UI state (compact cards, open panel, search…). */
  ui?: Partial<UiState>;
  width: number;
  /** The `branchAreas` message the host posts above the tabs (024). */
  areas?: BranchAreaView[];
}

/** A stand-in for VS Code's webview API holding `ui` as the saved state, before the page mounts. */
function installApi(ui: Partial<UiState>): void {
  let saved: unknown = { tab: "work", folds: {}, ...ui };
  const g = globalThis as {
    acquireVsCodeApi?: () => unknown;
    __vscodeApi?: unknown;
  };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => saved,
    setState: <T,>(s: T): T => ((saved = s), s),
  });
  delete g.__vscodeApi;
}

function Screen({ model, ui = {}, width, areas }: ScreenProps) {
  // Before App renders: its saved state is read on its first render.
  useState(() => installApi(ui));
  // After App's own effects (children run first): the host posts the model.
  useEffect(() => {
    window.dispatchEvent(new MessageEvent("message", { data: { type: "model", seq: 0, model } }));
    if (areas)
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: "branchAreas",
            areas,
            showRepositoryNames: new Set(areas.map((a) => a.repositoryId)).size > 1,
            siren: false,
          },
        }),
      );
  }, [model, areas]);
  return (
    <div
      style={{
        width,
        border: "1px solid var(--hairline)",
        borderRadius: 4,
        // clip, not hidden: hidden makes the frame the sticky container and nothing sticks (019 FR-015).
        overflow: "clip",
      }}
    >
      <App />
    </div>
  );
}

const groupsOf = (p: Pick<Project, "groups"> & { title: string }): GroupModel[] =>
  p.groups.map(({ cards, closed, ...header }) => ({
    key: `sprint:${header.title}`,
    header,
    cards: SECTION_ORDER.flatMap((category) =>
      cards.filter((c) => c.state.category === category).map((c) => withTrack(p.title, c)),
    ),
    closed: closed.map((c) => withTrack(p.title, c)),
  }));

function filtersOf(p: Pick<Project, "groups">, hidden: string[]): FilterPanelModel {
  const [type] = filterGroups(p, hidden);
  const cards = p.groups.flatMap((g) => [...g.cards, ...g.closed]);
  const countOf = (pick: (c: (typeof cards)[number]) => string | undefined, v: string) =>
    cards.filter((c) => pick(c) === v).length;
  // The listed items' states, as the host gives them (019 Q2): a hidden category hides its states.
  const states = new Map(cards.map((c) => [c.state.name, c.state]));
  // The type's icon, as the host gives it (filters.ts: the process's icon id of the type).
  const iconOf = new Map(cards.map((c) => [c.type.name, c.type.icon]));
  const state: FilterValueModel[] = [...states.values()].map((st) => ({
    value: st.name,
    label: st.name,
    hidden: hidden.includes(st.category),
    color: st.color,
    category: st.category as Category,
    count: countOf((c) => c.state.name, st.name),
  }));
  const typeValues: FilterValueModel[] = type!.values.map((v) => ({
    ...v,
    ...(iconOf.get(v.value) ? { icon: iconOf.get(v.value)! } : {}),
    count: countOf((c) => c.type.name, v.value),
  }));
  const generic = (rows: [string, string, number, boolean?][]): FilterValueModel[] =>
    rows.map(([value, label, count, hollow]) => ({
      value,
      label,
      hidden: false,
      count,
      ...(hollow ? { hollow: true } : {}),
    }));
  return {
    filters: {
      ...NO_FILTERS,
      hiddenTypes: typeValues.filter((v) => v.hidden).map((v) => v.value),
      hiddenStates: state.filter((v) => v.hidden).map((v) => v.value),
      hiddenPrStatuses: [],
    },
    groups: {
      type: typeValues,
      state,
      prStatus: generic([
        ["inReview", "In review", 2],
        ["ciFailed", "CI failed", 1],
        ["ready", "Ready to merge", 1],
        ["none", "No PR", 3, true],
      ]),
      priority: generic([
        ["1", "P1", 2],
        ["2", "P2", 3],
        ["none", "None", 2, true],
      ]),
      waiting: generic([
        ["open", "Predecessors open", 1],
        ["none", "None open", 4],
      ]),
      duplicates: generic([["duplicates", "Duplicates", 1]]),
    },
    hiddenInUse: hidden.length,
  };
}

const PRS = new Map<Project, ProjectPrs>([
  [AGILE, AGILE_PRS],
  [SCRUM, SCRUM_PRS],
  [CUSTOM, CUSTOM_PRS],
]);

const prModel = (c: PrCard): PullRequestCardModel => ({
  ...c,
  card: designCardOf(c),
  statusId: c.statusId ?? c.tone,
  workItemIds: c.workItemIds ?? [],
});

/** The cards being worked on, as full cards with their track (this window's branch first). */
const workingOnOf = (p: Project, opts: { none?: boolean } = {}): CardModel[] =>
  opts.none
    ? []
    : (WORKING_ON[p.title] ?? []).flatMap(({ id }) => {
        const card = p.groups.flatMap((g) => [...g.cards, ...g.closed]).find((c) => c.id === id);
        return card ? [withTrack(p.title, card) as CardModel] : [];
      });

/** A card of the project that holds finish in the design data (none in Agile, see data.ts). */
const FINISH: Map<Project, number> = new Map([
  [SCRUM, 28],
  [CUSTOM, 56],
]);

/** "Reviewed recently" (009 story 3): what I voted on, as the host builds it (core/sidebar/prs.ts). */
const REVIEWED: PrCard[] = [
  {
    key: "My Scrum project/41",
    id: 41,
    repoName: "My Scrum project",
    title: "Tokenize cards before saving them",
    statusLabel: "Waiting for approval",
    tone: "inFlight",
    mine: false,
    author: "User 2",
    isDraft: false,
    completed: false,
    workItemIds: [24],
    vote: { label: "You are waiting for the author", kind: "wait" },
  },
  {
    key: "My Scrum project/39",
    id: 39,
    repoName: "My Scrum project",
    title: "Card picker: keyboard support",
    statusLabel: "Completed",
    tone: "done",
    mine: false,
    author: "User 3",
    isDraft: false,
    completed: true,
    workItemIds: [31],
    vote: { label: "You approved", kind: "approve" },
  },
  {
    key: "My Scrum project/37",
    id: 37,
    repoName: "My Scrum project",
    title: "Drop the legacy checkout flow",
    statusLabel: "Completed",
    tone: "done",
    mine: false,
    author: "User 2",
    isDraft: false,
    completed: true,
    workItemIds: [],
    vote: { label: "You rejected it", kind: "reject" },
  },
];

interface SliceOpts {
  /** The "Reviewed · N" cards in the reviews box (Reviewed period 14 days). */
  reviewed?: boolean;
  /** My box with drafts hidden and completed ones hidden by the period (020 FR-015). */
  hidden?: boolean;
  /** Sources that failed. */
  failed?: MissingSource[];
  /** The completed PR of mine carries its phases (020 US5). */
  phases?: boolean;
  /** Nothing waits: an empty queue, no PRs of mine to fix or ship. */
  empty?: boolean;
  loading?: boolean;
}

/** The Now queue and the PRs tab of a project, as the host builds them (core/sidebar). */
function sliceOf(p: Project, opts: SliceOpts = {}) {
  const prs = PRS.get(p)!;
  const failed = opts.failed ?? [];
  const reviewsOk = !failed.includes("reviews") && !opts.loading && !opts.empty;
  const mineOk = !failed.includes("pullRequests") && !opts.loading;
  const mine = opts.empty ? [] : prs.mine;
  const pr = (verb: NeedsYouEntryModel["verb"], c: PrCard, reason: string): NeedsYouEntryModel => ({
    verb,
    key: `pr:${c.key}`,
    reason,
    subject: { kind: "pr", card: prModel(c) },
  });
  const finishId = FINISH.get(p);
  const finishCard = p.groups.flatMap((g) => g.cards).find((c) => c.id === finishId);
  const queue: NeedsYouEntryModel[] = [
    ...(reviewsOk
      ? prs.reviews.map((c) => pr("review", c, c.required ? "Required review" : "Optional review"))
      : []),
    ...(mineOk
      ? mine.filter((c) => c.tone === "yourMove").map((c) => pr("unblock", c, c.statusLabel))
      : []),
    ...(mineOk && finishCard && !opts.empty
      ? [
          {
            verb: "finish" as const,
            key: `wi:${finishCard.id}`,
            reason: "PR merged · every task closed",
            subject: {
              kind: "workItem" as const,
              card: withTrack(p.title, finishCard) as CardModel,
            },
          },
        ]
      : []),
    ...(mineOk
      ? mine.filter((c) => c.tone === "ready").map((c) => pr("ship", c, "Nothing blocks"))
      : []),
    ...(!opts.empty && !failed.includes("branches") && prs.deletable > 0
      ? [
          {
            verb: "clean" as const,
            key: "branches",
            reason: "",
            subject: { kind: "branches" as const, count: prs.deletable },
          },
        ]
      : []),
  ];
  const count = queue.filter((e) => e.verb !== "clean").length;
  const reviews = reviewsOk ? prs.reviews.length : 0;
  const active = mineOk ? mine.length : 0;
  const known = !opts.loading && failed.every((f) => f === "branches");
  const tabs = {
    now: known
      ? {
          count,
          highlight: count > 0,
          label: count
            ? `Now, ${count} need${count === 1 ? "s" : ""} you`
            : "Now, nothing needs you",
        }
      : { highlight: false, label: "Now" },
    prs: opts.loading
      ? { highlight: false, label: "PRs" }
      : {
          count: reviews + active,
          ...(reviews ? { reviews } : {}),
          ...(active ? { mine: active } : {}),
          highlight: reviews > 0,
          label: `PRs, ${[reviews ? `${reviews} to review` : "", active ? `${active} of yours` : ""].filter(Boolean).join(", ") || "nothing open"}`,
        },
  };
  const withExtra = <T extends object>(sec: T, extra: object): T =>
    "cards" in sec ? { ...sec, ...extra } : sec;
  const section = (title: string, ok: boolean, cards: PrCard[], failedText: string) =>
    opts.loading
      ? { unknown: true as const }
      : ok
        ? {
            title,
            cards: cards.map((c) =>
              opts.phases && c.completed ? { ...prModel(c), phases: PHASES } : prModel(c),
            ),
          }
        : { failed: failedText };
  return {
    tabs,
    now: {
      queue,
      missing: failed,
      ...(opts.loading ? { loading: true } : {}),
      workingOn: workingOnOf(p),
    },
    prs: {
      reviews: withExtra(
        section(
          "Waiting for your review",
          reviewsOk || !!opts.empty,
          opts.empty ? [] : prs.reviews,
          "Couldn't load reviews",
        ),
        opts.reviewed ? { reviewed: REVIEWED.map(prModel) } : {},
      ),
      mine: withExtra(
        section(
          "My pull requests",
          mineOk,
          opts.empty ? [] : opts.hidden ? mine : [...mine, COMPLETED_PR],
          "Couldn't load your pull requests",
        ),
        opts.hidden ? { hiddenDrafts: 1, hiddenCompleted: 1 } : {},
      ),
      options: {
        includeOptional: false,
        reviewedPeriod: opts.reviewed ? ("fortnight" as const) : ("hidden" as const),
        completedPeriod: opts.hidden ? ("hidden" as const) : ("week" as const),
        showDrafts: !opts.hidden,
      },
    },
  };
}

/** The sidebar of a project, as the host builds it: the strip, the three tabs and their content. */
function modelOf(
  p: Project,
  opts: {
    hidden?: string[];
    banner?: keyof typeof BANNERS;
    slice?: SliceOpts;
  } = {},
): SidebarViewModel {
  const hidden = opts.hidden ?? [];
  // A hidden category drops its cards; a group left empty is not drawn (FR-010).
  const shown = {
    groups: p.groups
      .map((g) => ({
        ...g,
        cards: g.cards.filter((c) => !hidden.includes(c.state.category)),
      }))
      .filter((g) => g.cards.length + g.closed.length > 0),
  };
  const all = p.groups.reduce((n, g) => n + g.cards.length, 0);
  const left = shown.groups.reduce((n, g) => n + g.cards.length, 0);
  const work = workTabs(shown)[0]!;
  const slice = sliceOf(p, opts.slice);
  return {
    ...(opts.banner ? { banner: BANNERS[opts.banner] } : {}),
    tabs: {
      ...slice.tabs,
      work: {
        count: work.count as number,
        highlight: false,
        label: work.accessibleLabel,
      },
    },
    now: slice.now,
    prs: slice.prs,
    work: {
      groups: groupsOf({ ...shown, title: p.title }),
      filters: filtersOf(p, hidden),
      hiddenByFilters: all - left,
      searchHints: searchHints(p),
    },
  };
}

const meta = {
  title: "Screens/Sidebar",
  component: Screen,
  // One page at a time: every screen holds the page's saved state, so no docs page of them all.
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

// ---- The Work tab (010 stories 1 and 4): the strip, the tabs and the Work tab, per process and width.

export const Agile260: Story = { args: { model: modelOf(AGILE), width: 260 } };
export const Agile300: Story = { args: { model: modelOf(AGILE), width: 300 } };
/** 024: the areas of the watched branches above the tabs of every tab. */
export const Agile300BranchAreas: Story = {
  args: { model: modelOf(AGILE), width: 300, areas: stacked },
};
export const Agile340: Story = {
  args: {
    model: modelOf(AGILE),
    width: 340,
    ui: { folds: { "closed:sprint:Iteration 2": false } },
  },
};
export const Scrum260: Story = { args: { model: modelOf(SCRUM), width: 260 } };
export const Scrum300Stale: Story = {
  args: { model: modelOf(SCRUM, { banner: "stale" }), width: 300 },
};
export const Scrum340: Story = { args: { model: modelOf(SCRUM), width: 340 } };
export const Custom260: Story = {
  args: { model: modelOf(CUSTOM), width: 260 },
};
export const Custom300: Story = {
  args: { model: modelOf(CUSTOM), width: 300 },
};
export const Custom340Throttled: Story = {
  args: { model: modelOf(CUSTOM, { banner: "throttled" }), width: 340 },
};

// ---- The Work tab's states (story 4).

/**
 * The not-started states hidden (the story hides their category): the badge reads 1, every group
 * of the filter panel is drawn with counts, a sprint left empty says so, a line counts the hidden cards.
 */
export const WorkFiltersOpen: Story = {
  args: {
    model: modelOf(SCRUM, { hidden: ["Proposed"] }),
    width: 300,
    ui: { filterPanelOpen: true },
  },
};
/** The line of a filter group in the open panel. */
const filterLine = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll<HTMLButtonElement>("button[aria-expanded][aria-controls]")].find(
    (b) => b.querySelector("[data-line]")?.children[1]?.textContent === name,
  );
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Another group open: PR (a press on its line closes Type's and shows its chips). */
export const WorkFiltersOtherGroup: Story = {
  args: WorkFiltersOpen.args as Story["args"],
  play: async ({ canvasElement }) => {
    for (let i = 0; i < 40 && !filterLine(canvasElement, "PR"); i++) await wait(50);
    filterLine(canvasElement, "PR")!.click();
    for (let i = 0; i < 40 && !canvasElement.querySelector('[role="group"][aria-label="PR"]'); i++)
      await wait(50);
    await expect(canvasElement.querySelector('[role="group"][aria-label="PR"]')).toBeTruthy();
    await expect(filterLine(canvasElement, "PR")!.getAttribute("aria-expanded")).toBe("true");
  },
};
/** The open group pressed again: every line is closed. */
export const WorkFiltersNoneOpen: Story = {
  args: WorkFiltersOpen.args as Story["args"],
  play: async ({ canvasElement }) => {
    for (let i = 0; i < 40 && !filterLine(canvasElement, "Type"); i++) await wait(50);
    filterLine(canvasElement, "Type")!.click();
    for (let i = 0; i < 40 && canvasElement.querySelector('[role="group"][aria-label="Type"]'); i++)
      await wait(50);
    await expect(canvasElement.querySelector('[role="group"][aria-label="Type"]')).toBeNull();
    await expect(filterLine(canvasElement, "Type")!.getAttribute("aria-expanded")).toBe("false");
  },
};
export const WorkFiltersOpen260: Story = {
  args: { ...WorkFiltersOpen.args, width: 260 } as Story["args"],
};
export const WorkFiltersOpen340: Story = {
  args: { ...WorkFiltersOpen.args, width: 340 } as Story["args"],
};
/** Expand all tasks was pressed: every list with tasks is open (019 FR-008). */
const WITH_TASKS = modelOf(SCRUM)
  .work.groups.flatMap((g) => [...g.cards, ...g.closed])
  .filter((c) => c.card?.tasks)
  .map((c) => c.id);
const ALL_IDS = modelOf(SCRUM)
  .work.groups.flatMap((g) => [...g.cards, ...g.closed])
  .map((c) => c.id);
const ALL_KEYS = modelOf(SCRUM).work.groups.map((g) => g.key);
const folded = Object.fromEntries(ALL_KEYS.map((k) => [`group:${k}`, true]));
/* The toolbar's levels (031 FR-011): the two buttons read "Collapse all cards" / "Expand all tasks" at rest. */
export const WorkLevelsRest: Story = { args: { model: modelOf(SCRUM), width: 300 } };
/** "Collapse all tasks" and, with nothing left to open, the disabled "Expand all". */
export const WorkLevelsTasksOpen: Story = {
  args: { model: modelOf(SCRUM), width: 300, ui: { tasksOpen: WITH_TASKS } },
};
/** "Collapse all sprints" and "Expand all cards". */
export const WorkLevelsAllCompact: Story = {
  args: { model: modelOf(SCRUM), width: 300, ui: { compact: ALL_IDS } },
};
/** The disabled "Collapse all" and "Expand all sprints". */
export const WorkLevelsAllFolded: Story = {
  args: { model: modelOf(SCRUM), width: 300, ui: { compact: ALL_IDS, folds: folded } },
};
/** Both buttons visible at 250 px. */
export const WorkLevels250: Story = { args: { model: modelOf(SCRUM), width: 250 } };
export const WorkTasksExpanded340: Story = {
  args: { model: modelOf(SCRUM), width: 340, ui: { tasksOpen: WITH_TASKS } },
};
export const WorkTasksExpandedCompact340: Story = {
  args: {
    model: modelOf(SCRUM),
    width: 340,
    ui: { compact: ALL_IDS.filter((id) => !WITH_TASKS.includes(id)), tasksOpen: WITH_TASKS },
  },
};
/**
 * 031 US4, `romeo-azdo.cards.ungrouped` on: the cards of both sprints in one list, in progress
 * first, one "N closed" row, no lane (the host joins the groups; here, as `oneGroup` does).
 */
function ungroupedOf(model: SidebarViewModel): SidebarViewModel {
  const cards = model.work.groups.flatMap((g) => g.cards);
  const all: GroupModel = {
    key: "all",
    header: { title: "All" },
    cards: SECTION_ORDER.flatMap((category) => cards.filter((c) => c.state.category === category)),
    closed: model.work.groups.flatMap((g) => g.closed),
  };
  return { ...model, work: { ...model.work, groups: [all], ungrouped: true } };
}
export const WorkUngrouped: Story = { args: { model: ungroupedOf(modelOf(SCRUM)), width: 300 } };
/** Ungrouped, the closed row open. */
export const WorkUngroupedClosedOpen: Story = {
  args: { model: ungroupedOf(modelOf(SCRUM)), width: 300, ui: { folds: { "closed:all": false } } },
};
/** Ungrouped, every card compact: Collapse is disabled (no sprint level, FR-018). */
export const WorkUngroupedAllCompact: Story = {
  args: { model: ungroupedOf(modelOf(SCRUM)), width: 300, ui: { compact: ALL_IDS } },
};
/** No listed card has tasks: Expand all and Collapse all are disabled. */
export const WorkNoTasks340: Story = {
  args: {
    model: {
      ...modelOf(SCRUM),
      work: {
        ...modelOf(SCRUM).work,
        groups: modelOf(SCRUM).work.groups.map((g) => {
          const bare = (c: CardModel): CardModel => {
            const { tasks: _t, ...rest } = c;
            return {
              ...rest,
              ...(c.card ? { card: { ...c.card, tasks: undefined } } : {}),
            } as CardModel;
          };
          return { ...g, cards: g.cards.map(bare), closed: g.closed.map(bare) };
        }),
      },
    },
    width: 340,
  },
};
export const WorkSearchNoMatch: Story = {
  args: {
    model: { ...modelOf(SCRUM), work: { ...modelOf(SCRUM).work, groups: [] } },
    width: 300,
    ui: { search: "refund" },
  },
};
export const WorkCompact: Story = {
  args: {
    model: modelOf(SCRUM),
    width: 300,
    ui: { compact: ALL_IDS.filter((id) => id !== 24) },
  },
};
export const WorkCompactNarrow: Story = {
  args: {
    model: modelOf(AGILE),
    width: 260,
    ui: {
      compact: modelOf(AGILE)
        .work.groups.flatMap((g) => [...g.cards, ...g.closed])
        .map((c) => c.id),
    },
  },
};
/** The sprint holding the working-on cards. */
function keptModel(p: Project): { model: SidebarViewModel; key: string } {
  const model = modelOf(p);
  const key = model.work.groups.find((g) =>
    [...g.cards, ...g.closed].some((c) => c.workingOn),
  )!.key;
  return { model, key };
}
const KEPT = keptModel(SCRUM);
/** A sprint folded keeps what you are working on under its header: here first, then the worktree (019 FR-006). */
export const WorkFoldedWorkingOn: Story = {
  args: { model: KEPT.model, width: 300, ui: { folds: { [`group:${KEPT.key}`]: true } } },
};
export const WorkFoldedWorkingOn260: Story = {
  args: { ...WorkFoldedWorkingOn.args, width: 260 } as Story["args"],
};
export const WorkFoldedWorkingOnCompact: Story = {
  args: {
    ...WorkFoldedWorkingOn.args,
    ui: { ...WorkFoldedWorkingOn.args!.ui, compact: ALL_IDS },
  },
};
/** Every sprint's cards repeated `times` over (new ids), so the page is long enough to scroll past a sprint. */
function tallModel(p: Project, times: number): SidebarViewModel {
  const model = modelOf(p);
  const tall = (g: GroupModel): GroupModel => ({
    ...g,
    cards: Array.from({ length: times }, (_, i) =>
      g.cards.map((c) => ({ ...c, id: c.id + (i + 1) * 1000 })),
    ).flat(),
  });
  return { ...model, work: { ...model.work, groups: model.work.groups.map(tall) } };
}
/** Scrolled until the second sprint's header pushes the first one up under the toolbar (019 FR-015). */
export const WorkHeaderPushed: Story = {
  args: { model: tallModel(SCRUM, 6), width: 300 },
  play: async ({ canvasElement }) => {
    const heads = () => [...canvasElement.querySelectorAll<HTMLElement>("[data-sticky]")];
    for (let i = 0; i < 60 && heads().length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    const [first, second] = heads();
    const toolbar = canvasElement.querySelector<HTMLElement>(".work-toolbar");
    await expect(first, "first sprint header").toBeTruthy();
    await expect(second, "second sprint header").toBeTruthy();
    await expect(toolbar, "toolbar").toBeTruthy();
    const headH = first!.getBoundingClientRect().height;
    // The line is the stuck toolbar's bottom. Half a header below it is the second sprint's place:
    // the first header is half pushed up. Layout settles over a few frames, so aim again.
    for (let i = 0; i < 5; i++) {
      const line = toolbar!.getBoundingClientRect().bottom;
      const place = second!.closest("li")!.getBoundingClientRect().top;
      window.scrollBy({ top: place - line - headH / 2, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 100));
    }
    const line = toolbar!.getBoundingClientRect().bottom;
    await expect(window.scrollY, "the page scrolled").toBeGreaterThan(100);
    await expect(
      toolbar!.getBoundingClientRect().top,
      "toolbar stuck at the top",
    ).toBeLessThanOrEqual(0);
    await expect(
      first!.getBoundingClientRect().top,
      "first header pushed above the line",
    ).toBeLessThan(line - 4);
    await expect(
      second!.getBoundingClientRect().top,
      "second header below the line",
    ).toBeGreaterThan(line);
  },
};
/** The filter panel is open while a sprint header is stuck: the header sits at the toolbar's bottom edge, the panel above it. */
export const WorkFiltersStuck: Story = {
  args: { model: tallModel(SCRUM, 6), width: 300, ui: { filterPanelOpen: true } },
  play: async ({ canvasElement }) => {
    const toolbar = () => canvasElement.querySelector<HTMLElement>(".work-toolbar")!;
    const stuck = () => canvasElement.querySelector<HTMLElement>("[data-stuck]");
    for (let i = 0; i < 60 && !toolbar(); i++) await wait(50);
    for (let i = 0; i < 40 && !stuck(); i++) {
      window.scrollBy({ top: 300, behavior: "instant" });
      await wait(100);
    }
    await wait(200);
    const head = stuck();
    await expect(head, "a header is stuck").toBeTruthy();
    const bar = toolbar().getBoundingClientRect();
    await expect(Math.abs(head!.getBoundingClientRect().top - bar.bottom)).toBeLessThan(1.5);
    const panel = toolbar().querySelector<HTMLElement>('[role="group"][aria-label="Filters"]');
    await expect(panel, "the panel is in the toolbar").toBeTruthy();
    await expect(panel!.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      head!.getBoundingClientRect().top + 1,
    );
  },
};

// ---- The Now tab (010 story 2): the queue, per process and width.

const now = { tab: "now" as const };
export const NowAgile260: Story = {
  args: { model: modelOf(AGILE), width: 260, ui: now },
};
export const NowAgile300: Story = {
  tags: ["readme"],
  parameters: {
    readme: {
      alt: "The Now tab of the Romeo sidebar with pull requests to review, to unblock and to ship, and the work in progress",
    },
  },
  args: { model: modelOf(AGILE), width: 300, ui: now },
};
export const NowAgile340: Story = {
  args: { model: modelOf(AGILE), width: 340, ui: now },
};
export const NowScrum260: Story = {
  args: { model: modelOf(SCRUM), width: 260, ui: now },
};
export const NowScrum300: Story = {
  args: { model: modelOf(SCRUM), width: 300, ui: now },
};
export const NowScrum340: Story = {
  args: { model: modelOf(SCRUM), width: 340, ui: now },
};
export const NowCustom260: Story = {
  args: { model: modelOf(CUSTOM), width: 260, ui: now },
};
export const NowCustom300: Story = {
  args: { model: modelOf(CUSTOM), width: 300, ui: now },
};
export const NowCustom340: Story = {
  args: { model: modelOf(CUSTOM), width: 340, ui: now },
};
/** Nothing needs you: the empty state, and a 0-free tab bar. */
export const NowEmpty: Story = {
  args: {
    model: modelOf(SCRUM, { slice: { empty: true } }),
    width: 300,
    ui: now,
  },
};
/** Reviews failed: the line instead of an empty review group, and no Now count. */
export const NowReviewsFailed: Story = {
  args: {
    model: modelOf(SCRUM, { slice: { failed: ["reviews"] } }),
    width: 300,
    ui: now,
  },
};
/** Two sources failed: a warning line each, with Retry at the right. */
export const NowTwoFailed: Story = {
  args: {
    model: modelOf(SCRUM, { slice: { failed: ["reviews", "pullRequests"] } }),
    width: 300,
    ui: now,
  },
};
/** The same, narrow: the label ellipsizes and Retry stays. */
export const NowTwoFailed260: Story = {
  args: { ...NowTwoFailed.args!, width: 260 },
};
/** Retry clicked on the first line: a turning glyph and "Retrying…". */
export const NowRetrying: Story = {
  args: NowTwoFailed.args!,
  // Story only: the busy state is kept (the 4 s reset of the page is not armed), so a screenshot
  // never races it. The page's own timing is unchanged.
  play: async ({ canvasElement }) => {
    const find = () =>
      [...canvasElement.querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.textContent === "Retry",
      );
    for (let i = 0; i < 100 && !find(); i++) await new Promise((r) => setTimeout(r, 20));
    const real = window.setTimeout;
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...a: unknown[]) =>
      ms === 4000 ? 0 : real(fn, ms, ...a)) as typeof window.setTimeout;
    try {
      find()?.click();
    } finally {
      window.setTimeout = real;
    }
    for (let i = 0; i < 100 && !canvasElement.textContent?.includes("Retrying…"); i++)
      await new Promise((r) => setTimeout(r, 20));
    if (!canvasElement.textContent?.includes("Retrying…")) throw new Error("Retrying… not shown");
  },
};
/** The same at 260 px: only the turning glyph (the word is its tooltip and for screen readers). */
export const NowRetrying260: Story = {
  args: { ...NowTwoFailed.args!, width: 260 },
  play: NowRetrying.play,
};
/** The same at 340 px: the glyph and "Retrying…". */
export const NowRetrying340: Story = {
  args: { ...NowTwoFailed.args!, width: 340 },
  play: NowRetrying.play,
};
/** A working-on card folded to Compact by its head, the other still Normal. */
export const NowWorkingFolded: Story = {
  args: { model: modelOf(SCRUM), width: 300, ui: { ...now, foldedWorking: [24] } },
};
/** An item both in the queue (finish) and on this branch: drawn once, in the queue, not under Working on. */
const queuedOnce = (): SidebarViewModel => {
  const base = modelOf(SCRUM);
  const card = workingOnOf(SCRUM).find((c) => c.id === 24)!;
  const now = base.now!;
  return {
    ...base,
    now: {
      ...now,
      queue: [
        ...now.queue.filter((e) => e.key !== "wi:24"),
        {
          verb: "finish",
          key: "wi:24",
          reason: "PR merged · every task closed",
          subject: { kind: "workItem", card },
        },
      ],
      workingOn: now.workingOn.filter((c) => c.id !== 24),
    },
  };
};
export const NowQueuedOnce: Story = {
  args: { model: queuedOnce(), width: 300, ui: now },
};
/** Before the first read of 008 and 009. */
export const NowLoading: Story = {
  args: {
    model: modelOf(AGILE, { slice: { loading: true } }),
    width: 300,
    ui: now,
  },
};

// ---- The PRs tab (010 FR-012): reviews, then mine, per process and width.

const prs = { tab: "prs" as const };
export const PrsAgile260: Story = {
  args: { model: modelOf(AGILE), width: 260, ui: prs },
};
export const PrsAgile300: Story = {
  args: { model: modelOf(AGILE), width: 300, ui: prs },
};
export const PrsAgile340: Story = {
  args: { model: modelOf(AGILE), width: 340, ui: prs },
};
export const PrsScrum260: Story = {
  args: { model: modelOf(SCRUM), width: 260, ui: prs },
};
export const PrsScrum300: Story = {
  args: { model: modelOf(SCRUM), width: 300, ui: prs },
};
export const PrsScrum340: Story = {
  args: { model: modelOf(SCRUM), width: 340, ui: prs },
};
export const PrsCustom260: Story = {
  args: { model: modelOf(CUSTOM), width: 260, ui: prs },
};
export const PrsCustom300: Story = {
  args: { model: modelOf(CUSTOM), width: 300, ui: prs },
};
export const PrsCustom340: Story = {
  args: { model: modelOf(CUSTOM), width: 340, ui: prs },
};
const bothCompact = { ...prs, prLayout: { reviews: "compact" as const, mine: "compact" as const } };
export const PrsCompact: Story = {
  args: {
    model: modelOf(SCRUM),
    width: 300,
    ui: bothCompact,
  },
};

// ---- Options rows and periods (020 US5): "Reviewed · N" in the reviews box, hidden counts in mine.
const reviewedSlice = { slice: { reviewed: true } };
export const PrsReviewed: Story = {
  args: { model: modelOf(SCRUM, reviewedSlice), width: 300, ui: prs },
};
export const PrsReviewed260: Story = {
  args: { model: modelOf(SCRUM, reviewedSlice), width: 260, ui: prs },
};
export const PrsReviewedCompact: Story = {
  args: { model: modelOf(SCRUM, reviewedSlice), width: 300, ui: bothCompact },
};
export const PrsReviewedCompact260: Story = {
  args: { model: modelOf(SCRUM, reviewedSlice), width: 260, ui: bothCompact },
};
export const PrsCompletedTimeline: Story = {
  args: { model: modelOf(SCRUM, { slice: { phases: true } }), width: 300, ui: prs },
};
export const PrsCompletedTimeline260: Story = {
  args: { model: modelOf(SCRUM, { slice: { phases: true } }), width: 260, ui: prs },
};
export const PrsCompletedTimeline340: Story = {
  args: { model: modelOf(SCRUM, { slice: { phases: true } }), width: 340, ui: prs },
};
export const PrsCompletedTimelineCompact: Story = {
  args: { model: modelOf(SCRUM, { slice: { phases: true } }), width: 300, ui: bothCompact },
};
export const PrsHiddenDraftsCompleted: Story = {
  args: { model: modelOf(SCRUM, { slice: { hidden: true } }), width: 300, ui: prs },
};
export const PrsHiddenDraftsCompleted260: Story = {
  args: { model: modelOf(SCRUM, { slice: { hidden: true } }), width: 260, ui: prs },
};
export const PrsHiddenCompact: Story = {
  args: { model: modelOf(SCRUM, { slice: { hidden: true } }), width: 300, ui: bothCompact },
};
export const PrsEmpty: Story = {
  args: {
    model: modelOf(SCRUM, { slice: { empty: true } }),
    width: 300,
    ui: prs,
  },
};
export const PrsReviewsFailed: Story = {
  args: {
    model: modelOf(SCRUM, { slice: { failed: ["reviews"] } }),
    width: 300,
    ui: prs,
  },
};
