import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { App } from "./App.tsx";
import { T } from "../../../design/data.ts";
import {
  AUTO_EXPANDED,
  EMPTY,
  EXPANDED,
  FILTER_MINE,
  FILTER_TEAM,
  FIND_TEAM,
  LOADING,
  MINE_DAYS_OFF,
  MINE_TODAY_OFF,
  NOT_CONNECTED,
  NO_DATES,
  READY,
  WHOLE_TEAM_ASLEEP,
  WHOLE_TEAM_CHOSEN,
  WHOLE_TEAM_DAYS_OFF,
  WHOLE_TEAM_DAY_BAND,
  WHOLE_TEAM_TODAY_OFF,
  WHOLE_TEAM_FAILED,
  WHOLE_TEAM_LOADING,
  WHOLE_TEAM_NOBODY,
  WHOLE_TEAM_PUBLICATION_LOADING,
  WHOLE_TEAM_READY,
  WHOLE_TEAM_WORK_FAILED,
  WHOLE_TEAM_WORK_LOADING,
} from "./fixtures.ts";
import type { Filter } from "../../core/find/filters.ts";
import { DEFAULT_VIEW } from "../../core/timeline/types.ts";
import type { TimelineModel } from "../timelineProtocol.ts";

// Screens: the real timeline page (App) fed a model, at a wide width so the NOW line and the
// band and stripes show. What is drawn here is what ships. Use the theme switch for dark and light.

interface ScreenProps {
  model: TimelineModel;
  width: number;
  /** Local density is the page's; the story clicks nothing, so compact is a second model-less story. */
  compact?: boolean;
  /** Scroll the track sideways by this many px: the label column stays pinned. */
  scrollX?: number;
  /** The height of the panel; short enough, the track also scrolls vertically. */
  height?: number;
  /** The stored width of the label column (default 300). */
  labelWidth?: number;
  /** Open this popover from the header, as a click on its button does. */
  open?: "legend" | "options" | "people";
  /** The search as the page had saved it (042): its text, and the row that is the current match. */
  find?: string;
  findCurrent?: string;
  /** The filters as the page had saved them (062). */
  filters?: Filter[];
}

function installApi(state?: unknown): void {
  const g = globalThis as {
    acquireVsCodeApi?: () => unknown;
    __vscodeApi?: unknown;
  };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => state,
    setState: <T,>(s: T): T => s,
  });
  delete g.__vscodeApi;
}

function Screen({
  model,
  width,
  compact,
  scrollX,
  height = 560,
  labelWidth,
  open,
  find,
  findCurrent,
  filters,
}: ScreenProps) {
  useState(() =>
    installApi(
      find === undefined && !filters
        ? undefined
        : { find: { text: find ?? "", filters: filters ?? [] }, findCurrent },
    ),
  );
  useEffect(() => {
    window.dispatchEvent(new MessageEvent("message", { data: { type: "model", seq: 0, model } }));
  }, [model]);
  useEffect(() => {
    if (!compact) return;
    document.querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')?.click();
  }, [compact, model]);
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      document
        .querySelector<HTMLButtonElement>(
          open === "people"
            ? '.tl-head button[aria-haspopup="dialog"][aria-label^="People"]'
            : `.tl-head button[aria-label="${open === "legend" ? "Legend" : "View options"}"]`,
        )
        ?.click();
    }, 50);
    return () => clearTimeout(id);
  }, [open, model]);
  useEffect(() => {
    if (!scrollX) return;
    const id = setTimeout(() => {
      const el = document.querySelector<HTMLElement>(".tl-scroll");
      if (el) el.scrollLeft = scrollX;
    }, 50);
    return () => clearTimeout(id);
  }, [scrollX, model]);
  return (
    <div
      style={{
        width,
        maxWidth: "100%",
        height,
        display: "block",
        overflow: "hidden",
        border: "1px solid var(--hairline)",
        borderRadius: 4,
      }}
    >
      <App {...(labelWidth ? { initialLabelWidth: labelWidth } : {})} />
    </div>
  );
}

const meta = {
  title: "Screens/Timeline",
  component: Screen,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FirstLoad: Story = { args: { model: LOADING, width: 1100 } };
export const Empty: Story = { args: { model: EMPTY, width: 1100 } };
export const NoDates: Story = { args: { model: NO_DATES, width: 1100 } };
export const Normal: Story = {
  tags: ["readme"],
  parameters: { readme: { alt: "The sprint timeline with state bars and pull request phases" } },
  args: { model: READY, width: 1100 },
};
export const Compact: Story = {
  args: { model: READY, width: 1100, compact: true },
};
export const Collapsed: Story = { args: { model: READY, width: 1100 } };
export const Expanded: Story = { args: { model: EXPANDED, width: 1100 } };
export const AutoExpandedNeedsYou: Story = {
  args: { model: AUTO_EXPANDED, width: 1100 },
};

/** The track scrolled sideways: the label column (rows and section labels) stays pinned over the frosted strip, with child rows
 * open and a panel short enough to scroll vertically (the horizontal scrollbar sits at the bottom). */
export const ScrolledSideways: Story = {
  args: { model: EXPANDED, width: 700, scrollX: 260, height: 360 },
};

/** The label column resized (stored width 420 px); drag the right edge of the column or focus it and use the arrows. */
export const WideLabelColumn: Story = {
  args: { model: EXPANDED, width: 1100, labelWidth: 420 },
};
export const WideLabelColumnLoading: Story = {
  args: { model: LOADING, width: 1100, labelWidth: 420 },
};

/** Zoom at 200 %: the days are twice as wide and the track scrolls sideways; the zoom reads 200 %. */
export const Zoomed: Story = {
  args: {
    model: { ...READY, view: { ...DEFAULT_VIEW, zoom: 200 } },
    width: 1100,
    scrollX: 400,
  },
};

/** The view options open under the header (the sliders button is drawn pressed). The page caps the popover at the panel's
 * bottom and scrolls it inside; the frame is tall enough for all of it at the narrowest checked width (260 px). */
export const OptionsOpen: Story = {
  args: {
    model: { ...READY, view: DEFAULT_VIEW },
    width: 1100,
    height: 640,
    open: "options",
  },
};

/** The legend open under the header, with the states of the items on the timeline. */
export const LegendOpen: Story = {
  args: { model: READY, width: 1100, height: 520, open: "legend" },
};

/** Whole team, nobody chosen: the header has the scope toggle and People 0; only your section shows. */
export const WholeTeamNobodyChosen: Story = {
  args: { model: WHOLE_TEAM_NOBODY, width: 1100 },
};

/** Not connected: the scope toggle is disabled. */
export const ScopeDisabled: Story = {
  args: { model: NOT_CONNECTED, width: 1100 },
};

/** Whole team with the picker open: a team ticked (its members locked "via"), one person by hand. */
export const PeoplePickerOpen: Story = {
  args: { model: WHOLE_TEAM_CHOSEN, width: 1100, height: 640, open: "people" },
};

/** The picker open while the teams' members are read. */
export const PeoplePickerLoading: Story = {
  args: { model: WHOLE_TEAM_LOADING, width: 1100, height: 640, open: "people" },
};

/** The picker open, the teams could not be read: Retry, the chosen people stay. */
export const PeoplePickerFailed: Story = {
  args: { model: WHOLE_TEAM_FAILED, width: 1100, height: 640, open: "people" },
};

/** A narrow tab: the scope toggle and People wrap with the title line. */
export const WholeTeamNarrow: Story = {
  args: { model: WHOLE_TEAM_CHOSEN, width: 560 },
};

/** Whole team, ready: You open, Iris open (one row expanded: read-only PR and task), Tom folded, Maya without work. */
export const WholeTeamReady: Story = {
  tags: ["readme"],
  parameters: {
    readme: { alt: "The sprint timeline in Whole team mode, with a section for each teammate" },
  },
  args: { model: WHOLE_TEAM_READY, width: 1100, height: 760 },
};

/** Whole team, ready, a waiting PR whose publication is still read: faded bar, "reading…", the footer says what is read. */
export const WholeTeamPublicationLoading: Story = {
  args: { model: WHOLE_TEAM_PUBLICATION_LOADING, width: 1100, height: 760 },
};

/** The same at 340 px: the labels truncate, nothing overflows. */
export const WholeTeamPublicationLoadingNarrow: Story = {
  args: { model: WHOLE_TEAM_PUBLICATION_LOADING, width: 340, height: 760 },
};

/** Whole team, the people's work being read: headers with skeleton rows, the only text in the footer. */
export const WholeTeamLoadingWork: Story = {
  args: { model: WHOLE_TEAM_WORK_LOADING, width: 1100 },
};

/** Whole team, the people's work could not be read: your section is unaffected, the error and Retry in the footer. */
export const WholeTeamFailedWork: Story = {
  args: { model: WHOLE_TEAM_WORK_FAILED, width: 1100 },
};

/** Whole team, asleep items name their owners in the footer. */
export const WholeTeamAsleepOwners: Story = {
  args: { model: WHOLE_TEAM_ASLEEP, width: 1100 },
};

/** A narrow tab (340 px): no overflow of the page, the headers and rails follow the label column. */
export const WholeTeamReadyNarrow: Story = {
  args: { model: WHOLE_TEAM_READY, width: 340, height: 760 },
};
export const WholeTeamFailedNarrow: Story = {
  args: { model: WHOLE_TEAM_WORK_FAILED, width: 340 },
};
export const WholeTeamNobodyNarrow: Story = {
  args: { model: WHOLE_TEAM_NOBODY, width: 340 },
};

/** A wide tab (1200 px). */
export const WholeTeamReadyWide: Story = {
  args: { model: WHOLE_TEAM_READY, width: 1200, height: 760 },
};

/** Mine with your own day off (Fr 27): striped over every row, a dashed tick at the day ("OFF" in its tooltip). */
export const MineWithDaysOff: Story = {
  args: { model: MINE_DAYS_OFF, width: 1100 },
};

/** Whole team with days off: the stripes over each person's rows, "OFF" in their header, the avatars above the days. */
export const WholeTeamWithDaysOff: Story = {
  args: { model: WHOLE_TEAM_DAYS_OFF, width: 1100, height: 760 },
};

/** A day off of the whole team: one band from the day label through the headers to the last row. */
export const WholeTeamWithDayBand: Story = {
  args: { model: WHOLE_TEAM_DAY_BAND, width: 1100, height: 760 },
};

/** The same at 340 px: nothing overflows. */
export const WholeTeamWithDaysOffNarrow: Story = {
  args: { model: WHOLE_TEAM_DAYS_OFF, width: 340, height: 760 },
};
export const MineWithDaysOffNarrow: Story = {
  args: { model: MINE_DAYS_OFF, width: 340 },
};

/** Today is your day off (Mine): OFF clear of the NOW label and the day label. */
export const MineTodayOff: Story = { args: { model: MINE_TODAY_OFF, width: 1100 } };
/** Today is a day off in Whole team. */
export const WholeTeamTodayOff: Story = {
  args: { model: WHOLE_TEAM_TODAY_OFF, width: 1100, height: 760 },
};

const light = { globals: { theme: "light" } };

/** Searching in Whole team at 700 px (042): the tools on a second row; #124 is the current match, what holds no match
 * fades, and Tom, folded, holds one too. */
export const FindWholeTeam: Story = {
  args: { model: FIND_TEAM, width: 700, height: 760, find: "export", findCurrent: "i124" },
};
export const FindWholeTeamLight: Story = { ...FindWholeTeam, ...light };
/** The current match is a pull request under an open item. */
export const FindChildRow: Story = {
  args: { model: EXPANDED, width: 700, find: "csv", findCurrent: "p41c" },
};
export const FindChildRowLight: Story = { ...FindChildRow, ...light };
export const FindMine: Story = { args: { model: READY, width: 700, find: "now line" } };
/** No match: everything fades. */
export const FindNoMatch: Story = { args: { model: FIND_TEAM, width: 700, find: "exprot" } };
export const FindNoMatchLight: Story = { ...FindNoMatch, ...light };
/** From about 870 px of header the pickers, the box and the tools are on one row. */
export const FindOneRow: Story = {
  args: { model: FIND_TEAM, width: 960, height: 760, find: "export" },
};
export const FindFirstLoad: Story = { args: { model: LOADING, width: 700 } };

const byTag = (...values: string[]): Filter[] => [{ property: "tags", values }];

/** Mine filtered by a tag (062): what is filtered in the bar, the pull request row lit with its item, the reviews faded. */
export const FilteredMine: Story = {
  args: { model: FILTER_MINE, width: 700, height: 640, filters: byTag("api") },
};
export const FilteredMineLight: Story = { ...FilteredMine, ...light };
/** Whole team filtered by two properties; the current match is a Task row's item. */
export const FilteredWholeTeam: Story = {
  args: {
    model: FILTER_TEAM,
    width: 700,
    height: 760,
    filters: [{ property: "type", values: [T.UserStory.name] }, ...byTag("api")],
    findCurrent: "i124",
  },
};
export const FilteredWholeTeamLight: Story = { ...FilteredWholeTeam, ...light };
/** Only a Task under a folded person has the tag: the header stays lit, nothing opens. */
export const FilteredFoldedPerson: Story = {
  args: { model: FILTER_TEAM, width: 700, height: 1300, filters: byTag("urgent") },
};
export const FilteredFoldedPersonLight: Story = { ...FilteredFoldedPerson, ...light };
/** Filters and text add up: the pull request row is the one match. */
export const FilteredWithText: Story = {
  args: { model: FILTER_MINE, width: 700, height: 640, find: "csv rows", filters: byTag("api") },
};
export const FilteredWithTextLight: Story = { ...FilteredWithText, ...light };
/** A ticked tag that nothing has: "no match", everything fades, the bar still saying what is filtered. */
export const FilteredNoMatch: Story = {
  args: { model: FILTER_MINE, width: 700, filters: byTag("gone") },
};
export const FilteredNoMatchLight: Story = { ...FilteredNoMatch, ...light };
