import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { PersonSection as Model } from "../../../core/timeline/types.ts";
import {
  AXIS,
  IRIS_PERSON,
  IRIS_SECTIONS,
  IRIS_WAITING,
  MAYA_WAITING,
  MAYA_EMPTY,
  SAM_LOADING,
  SECTIONS,
  TOM_FOLDED,
} from "../../timeline/fixtures.ts";
import { axisScale } from "../../../core/timeline/boardRows.ts";
import { DEFAULT_DAY_WIDTH, gridVars } from "../dayGrid.ts";
import { TimelineRow } from "../TimelineRow/TimelineRow.tsx";
import { TimelineSection } from "../TimelineSection/TimelineSection.tsx";
import { PersonSection } from "./PersonSection.tsx";

const days = AXIS?.days.length ?? 12;
/** The days of the axis on the board's scale: the stripes over a person's rows are drawn on it. */
const scale = AXIS ? axisScale(AXIS.days, DEFAULT_DAY_WIDTH) : undefined;

const meta = {
  title: "Rows/PersonSection",
  component: PersonSection,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    layout: "fullscreen",
  },
  args: scale ? { scale } : {},
  decorators: [
    (Story) => (
      <div
        style={{
          ...gridVars(DEFAULT_DAY_WIDTH, days),
          ["--label-width" as string]: "260px",
          ["--section-col" as string]: "140px",
          ["--page-gutter" as string]: "20px",
          ["--gutter" as string]: "20px",
          padding: "var(--space-3) 0",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PersonSection>;
export default meta;
type Story = StoryObj<typeof meta>;

const rows = (sections: Model["sections"]) =>
  sections.map((s) => (
    <TimelineSection key={s.id} section={s}>
      {s.rows.map((r) => (
        <TimelineRow
          key={r.id}
          row={r}
          density="normal"
          dayCount={days}
          onToggle={() => undefined}
        />
      ))}
    </TimelineSection>
  ));

const you: Model = {
  id: "me",
  name: "You",
  you: true,
  folded: false,
  summary: "2 need you · 1 asleep",
  sections: SECTIONS,
};

/** The user's: the accent rail, 014's sections and buttons. */
export const You: Story = {
  args: { person: you, count: "3 open · 1 done", children: rows(SECTIONS) },
};
/** Another person: their colour, the summary with the user's move in amber, read-only rows. */
export const Open: Story = {
  args: {
    person: IRIS_PERSON,
    count: "3 open · 1 done",
    children: rows(IRIS_SECTIONS),
  },
};
export const Folded: Story = {
  args: { person: TOM_FOLDED, count: "1 open" },
};
/** Chosen without work: still has a section. */
export const NoWorkItem: Story = {
  args: { person: MAYA_EMPTY, count: "0 open", empty: true },
};
/** Their work is being read: a grey bar, one grey row, no count, no "No work item". */
export const Loading: Story = {
  args: { person: SAM_LOADING, empty: true },
};
export const LoadingFolded: Story = {
  args: { person: { ...SAM_LOADING, folded: true } },
};
export const NoSummary: Story = {
  args: {
    person: { ...IRIS_PERSON, summary: "" },
    count: "3 open · 1 done",
    children: rows(IRIS_SECTIONS),
  },
};
export const LongName: Story = {
  args: {
    person: {
      ...IRIS_PERSON,
      name: "Iris Mendel-Okonkwo van der Berg-Kowalczyk the Third",
    },
    count: "3 open · 1 done",
    children: rows(IRIS_SECTIONS),
  },
};
/** Names and summaries are text, never markup. */
export const MarkupInName: Story = {
  args: {
    person: { ...MAYA_EMPTY, name: "<b>Eve</b> <i>&amp;</i>" },
    count: "0 open",
    empty: true,
  },
};

const waitingOf = (
  folded: boolean,
  rowsOf: Model["sections"][number]["rows"],
): Model["sections"] => [
  {
    id: "waiting",
    title: "WAITING FOR REVIEW",
    folded,
    summary: `${rowsOf.length} waiting`,
    rows: rowsOf,
  },
];

/** WAITING FOR REVIEW of another person (015 US3), open at first: your PR, required, an author. */
export const WaitingOpen: Story = {
  args: {
    person: IRIS_PERSON,
    children: rows(waitingOf(false, IRIS_WAITING.slice(0, 2))),
  },
};
/** Folded: the heading and its count only. */
export const WaitingFolded: Story = {
  args: {
    person: IRIS_PERSON,
    children: rows(waitingOf(true, IRIS_WAITING.slice(0, 2))),
  },
};
/** The publication of one PR is still read: its bar starts at creation, faded, with "reading…". */
export const WaitingPublicationLoading: Story = {
  args: {
    person: IRIS_PERSON,
    children: rows(waitingOf(false, IRIS_WAITING)),
  },
};
/** Nothing waits: the section is absent (no heading), only their work shows. */
export const WaitingAbsent: Story = {
  args: {
    person: {
      ...IRIS_PERSON,
      summary: "your #124 waits on Iris Mendel · 1 review for you",
    },
    children: rows(IRIS_SECTIONS.filter((s) => s.id !== "waiting")),
  },
};
/** No work item, a PR waits for their review: "No work item" line, then the folded waiting list. */
export const WaitingWithoutWork: Story = {
  args: {
    person: MAYA_WAITING,
    empty: true,
    children: rows(MAYA_WAITING.sections),
  },
};

/** Days off (015 US4): the stripes behind the summary, "OFF" on the band's bottom edge (its tooltip), the stripes over the rows. */
export const WithDaysOff: Story = {
  decorators: [
    (Story) => (
      <div style={{ overflowX: "auto" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    person: { ...IRIS_PERSON, summary: `${IRIS_PERSON.summary} · 3 days off` },
    count: "3 open · 1 done",
    off: [
      { from: 2, to: 4, days: 2, title: "Iris Mendel · off We 18 – Th 19" },
      { from: 9, to: 10, days: 1, title: "Iris Mendel · off Fr 27" },
    ],
    // The band meets the stripes of Th 19.
    bandRuns: [[3, 5]],
    children: rows(IRIS_SECTIONS),
  },
};
/** A weekend (the axis' band) in the header lane, under the summary, with no day off of the person. */
export const WithBand: Story = {
  decorators: [
    (Story) => (
      <div style={{ overflowX: "auto" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    person: IRIS_PERSON,
    count: "3 open · 1 done",
    bandRuns: [
      [2, 4],
      [7, 9],
    ],
    children: rows(IRIS_SECTIONS),
  },
};
/** The user's own section: one day off. */
export const YouWithDaysOff: Story = {
  decorators: [
    (Story) => (
      <div style={{ overflowX: "auto" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    person: { ...you, summary: "2 need you · 1 asleep · 1 day off" },
    count: "3 open · 1 done",
    off: [{ from: 9, to: 10, days: 1, title: "You · off Fr 27" }],
    bandRuns: [[5, 7]],
    children: rows(SECTIONS),
  },
};
/** Folded: the stripes of the rows go with them, the header keeps its own. */
export const FoldedWithDaysOff: Story = {
  decorators: [
    (Story) => (
      <div style={{ overflowX: "auto" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    person: TOM_FOLDED,
    count: "1 open",
    off: [{ from: 9, to: 10, days: 1, title: "Tom Reyes · off Fr 27" }],
  },
};

/** 022: the team the person belongs to, after the summary. */
export const OneTeam: Story = {
  args: {
    person: { ...IRIS_PERSON, teams: ["Platform"] },
    count: "3 open · 1 done",
    children: rows(IRIS_SECTIONS),
  },
};
/** Several teams, comma-joined: one line, an ellipsis when cut (tooltip: the full list). */
export const SeveralTeams: Story = {
  args: {
    person: {
      ...IRIS_PERSON,
      teams: ["Platform", "Growth", "Payments and billing", "Developer experience", "Mobile"],
    },
    count: "3 open · 1 done",
    children: rows(IRIS_SECTIONS),
  },
};
/** No teams known: nothing after the summary (same as `NoSummary`'s neighbours). */
export const NoTeams: Story = {
  args: {
    person: { ...IRIS_PERSON, teams: undefined },
    count: "3 open · 1 done",
    children: rows(IRIS_SECTIONS),
  },
};
/** Scrolled right: OFF hides under the pinned label column, like the bars (the page's frosted strip, page.css `.tl-pinned`, is drawn here too). */
export const OffScrolledUnderLabel: Story = {
  decorators: [
    (Story) => (
      <div
        ref={(el) => {
          if (el) requestAnimationFrame(() => (el.scrollLeft = 3 * DEFAULT_DAY_WIDTH));
        }}
        style={{ overflowX: "auto", width: 520 }}
      >
        <div style={{ position: "relative", width: "max-content" }}>
          <div
            aria-hidden="true"
            style={{ position: "absolute", inset: 0, zIndex: 8, pointerEvents: "none" }}
          >
            <div
              style={{
                position: "sticky",
                left: 0,
                width: 300,
                height: "100%",
                boxSizing: "border-box",
                background: "color-mix(in srgb, var(--bg) 72%, transparent)",
                backdropFilter: "blur(5px)",
              }}
            />
          </div>
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    person: { ...IRIS_PERSON, teams: ["Platform"] },
    count: "3 open · 1 done",
    off: [{ from: 1, to: 3, days: 2, title: "Iris Mendel · off Tu 17 – We 18" }],
    children: rows(IRIS_SECTIONS),
  },
};
