import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import {
  AGILE,
  BANNERS,
  CUSTOM,
  SCRUM,
  filterGroups,
  searchHints,
  workTabs,
  type Project,
} from "../../../design/data.ts";
import { SECTION_ORDER } from "../components/StatusSection/sections.ts";
import type { FilterPanelModel, GroupModel, SidebarViewModel } from "../protocol.ts";
import { App, type UiState } from "./App.tsx";

// Screens: the real sidebar page (App), fed a view model built from the recorded design data
// (design/data.ts), at the widths of a sidebar. This is where a page is reviewed: what is drawn
// here is what ships. Use the theme switch of the toolbar for dark, light and high contrast.

interface ScreenProps {
  model: SidebarViewModel;
  /** The page's saved UI state (density, open panel, search, unfolded cards…). */
  ui?: Partial<UiState>;
  width: number;
}

/** A stand-in for VS Code's webview API holding `ui` as the saved state, before the page mounts. */
function installApi(ui: Partial<UiState>): void {
  let saved: unknown = { tab: "work", folds: {}, ...ui };
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => saved,
    setState: <T,>(s: T): T => ((saved = s), s),
  });
  delete g.__vscodeApi;
}

function Screen({ model, ui = {}, width }: ScreenProps) {
  // Before App renders: its saved state is read on its first render.
  useState(() => installApi(ui));
  // After App's own effects (children run first): the host posts the model.
  useEffect(() => {
    window.dispatchEvent(new MessageEvent("message", { data: { type: "state", model } }));
  }, [model]);
  return (
    <div
      style={{
        width,
        border: "1px solid var(--hairline)",
        borderRadius: 4,
        overflow: "hidden",
      }}
    >
      <App />
    </div>
  );
}

const groupsOf = (p: Pick<Project, "groups">): GroupModel[] =>
  p.groups.map(({ cards, closed, ...header }) => ({
    key: `sprint:${header.title}`,
    header,
    sections: SECTION_ORDER.map((category) => ({
      category,
      cards: cards.filter((c) => c.state.category === category),
    })).filter((s) => s.cards.length > 0),
    closed,
  }));

function filtersOf(p: Pick<Project, "groups">, hidden: string[]): FilterPanelModel {
  const [type, category] = filterGroups(p, hidden);
  return {
    filters: {
      hiddenTypes: type!.values.filter((v) => v.hidden).map((v) => v.value),
      hiddenCategories: category!.values
        .filter((v) => v.hidden)
        .map((v) => v.value as FilterPanelModel["filters"]["hiddenCategories"][number]),
      hiddenPrStatuses: [],
    },
    groups: { type: type!.values, category: category!.values },
    hiddenInUse: hidden.length,
  };
}

/** The sidebar of a project, as the host builds it in slice A (the Work tab alone). */
function modelOf(
  p: Project,
  opts: { hidden?: string[]; banner?: keyof typeof BANNERS } = {},
): SidebarViewModel {
  const hidden = opts.hidden ?? [];
  // A hidden category drops its cards; a group left empty is not drawn (FR-010).
  const shown = {
    groups: p.groups
      .map((g) => ({ ...g, cards: g.cards.filter((c) => !hidden.includes(c.state.category)) }))
      .filter((g) => g.cards.length + g.closed.length > 0),
  };
  const all = p.groups.reduce((n, g) => n + g.cards.length, 0);
  const left = shown.groups.reduce((n, g) => n + g.cards.length, 0);
  const work = workTabs(shown)[0]!;
  return {
    ...(opts.banner ? { banner: BANNERS[opts.banner] } : {}),
    ...(p.strip ? { strip: p.strip } : {}),
    tabs: { work: { count: work.count as number, highlight: false, label: work.accessibleLabel } },
    work: {
      groups: groupsOf(shown),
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

// ---- Slice A (010 stories 1 and 4): the strip, the tabs and the Work tab, per process and width.

export const Agile260: Story = { args: { model: modelOf(AGILE), width: 260 } };
export const Agile300: Story = { args: { model: modelOf(AGILE), width: 300 } };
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
export const Custom260: Story = { args: { model: modelOf(CUSTOM), width: 260 } };
export const Custom300: Story = { args: { model: modelOf(CUSTOM), width: 300 } };
export const Custom340Throttled: Story = {
  args: { model: modelOf(CUSTOM, { banner: "throttled" }), width: 340 },
};

// ---- The Work tab's states (story 4).

/** Not started hidden: the badge reads 1, B Sprint 1 is not drawn, a note counts the hidden cards. */
export const WorkFiltersOpen: Story = {
  args: {
    model: modelOf(SCRUM, { hidden: ["Proposed"] }),
    width: 300,
    ui: { filterPanelOpen: true },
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
  args: { model: modelOf(SCRUM), width: 300, ui: { density: "compact", unfolded: ["wi:24"] } },
};
export const WorkCompactNarrow: Story = {
  args: { model: modelOf(AGILE), width: 260, ui: { density: "compact" } },
};
export const StripLoading: Story = {
  args: {
    model: {
      ...modelOf(AGILE),
      strip: { skeleton: true },
      work: { groups: [], hiddenByFilters: 0 },
    },
    width: 300,
  },
};
