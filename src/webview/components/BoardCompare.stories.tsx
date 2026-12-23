import { composeStories, type Meta, type StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Theme } from "../../../design/bundle/Theme.tsx";
import * as laneLabelStories from "./LaneLabel/LaneLabel.stories.tsx";
import * as peopleStories from "./PeopleBoard/PeopleBoard.stories.tsx";
import * as personStories from "./PersonSection/PersonSection.stories.tsx";
import * as sharedStories from "./SharedCapacity/SharedCapacity.stories.tsx";
import * as teamsStories from "./TeamsBoard/TeamsBoard.stories.tsx";
import * as rowStories from "./TimelineRow/TimelineRow.stories.tsx";
import * as sectionStories from "./TimelineSection/TimelineSection.stories.tsx";
import laneLabelCss from "./LaneLabel/LaneLabel.module.css";
import peopleCss from "./PeopleBoard/PeopleBoard.module.css";
import personCss from "./PersonSection/PersonSection.module.css";
import sharedCss from "./SharedCapacity/SharedCapacity.module.css";
import rowCss from "./TimelineRow/TimelineRow.module.css";
import sectionCss from "./TimelineSection/TimelineSection.module.css";

/**
 * 058: temporary comparisons, one story per role. Each shows the real pieces of the role from every
 * board, at 700 px in dark and light, with their sizes and the nearest token step of each off-scale
 * value. The owner picks the piece that stays (spec "Decisions per role"); the story goes when the
 * role is done.
 */
const meta = {
  title: "Board/Compare",
  parameters: { boardsUI: { hidden: true } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const W = 700;

/** A piece in both themes, one under the other, at the panel width; its parts outlined, their names at the right, level with them. */
function Both({
  height,
  marks,
  children,
}: {
  height?: number;
  marks: readonly Mark[];
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      {(["dark", "light"] as const).map((theme) => (
        <div key={theme} className="flex flex-col gap-1">
          <span className="text-caption text-fg-subtle">{theme}</span>
          <Theme theme={theme}>
            <Marked marks={marks} height={height}>
              {children}
            </Marked>
          </Theme>
        </div>
      ))}
    </div>
  );
}

function Piece({
  letter,
  name,
  boards,
  height,
  marks = [],
  children,
}: {
  letter: string;
  name: string;
  boards: string;
  height?: number;
  /** The parts this piece is compared on: outlined in the frame, named at its right. */
  marks?: readonly Mark[];
  children: ReactNode;
}) {
  const parts = [...new Set(marks.map((m) => m.part))];
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 text-heading font-semibold">
        {letter}. {name}
      </h2>
      <p className="m-0 text-meta text-fg-muted">Used by: {boards}</p>
      {parts.length > 0 ? (
        <p className="m-0 flex items-center gap-2 text-meta text-fg-muted">
          Outlined:
          {parts.map((part) => (
            <Tag key={part} part={part} />
          ))}
        </p>
      ) : null}
      <Both marks={marks} {...(height ? { height } : {})}>
        {children}
      </Both>
    </section>
  );
}

/** The property table: one row per property, one column per piece. "a → b" is today's value and its token step. */
function Sizes({ heads, rows }: { heads: string[]; rows: [string, ...string[]][] }) {
  return (
    <table className="border-collapse text-meta" style={{ maxWidth: 1400 }}>
      <thead>
        <tr>
          <th className="border-b border-hairline-strong px-2 py-1 text-left text-fg-muted" />
          {heads.map((h) => (
            <th
              key={h}
              className="border-b border-hairline-strong px-2 py-1 text-left font-semibold"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([what, ...cells]) => (
          <tr key={what}>
            <td className="border-b border-hairline px-2 py-1 align-top font-medium whitespace-nowrap text-fg-muted">
              {what}
            </td>
            {cells.map((c, i) => (
              <td key={i} className="border-b border-hairline px-2 py-1 align-top">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------- Role 3: the three parts and their names

/**
 * The three parts role 3 compares, each always called by the same name, in the tables, the
 * frames (an outline in its colour with its name) and the questions:
 * - **Section header**: the row that starts one person's or one team's block.
 * - **Group header**: a row that starts a group of rows inside a section ("In progress", "Development").
 * - **Row label**: the left cell of one row of bars or cards (the part that stays when the row scrolls).
 */
type Part = "Section header" | "Group header" | "Row label";
const PART_COLOUR: Record<Part, string> = {
  "Section header": "var(--accent)",
  "Group header": "var(--warning)",
  "Row label": "var(--success)",
};

/** A part to outline: every element `selector` finds in the piece, as far as it shows in the frame. */
interface Mark {
  part: Part;
  selector: string;
}

interface Box {
  key: string;
  part: Part;
  left: number;
  top: number;
  width: number;
  height: number;
}

const GUTTER = 150;
const TAG_H = 18;

/** A part's name on its colour. */
function Tag({ part }: { part: Part }) {
  return (
    <span
      className="px-1 text-caption font-semibold whitespace-nowrap text-accent-fg"
      style={{ background: PART_COLOUR[part] }}
    >
      {part}
    </span>
  );
}

/**
 * The frame of a piece, with an outline over every element the marks find in it, and each
 * outline's name in a column at the right of the frame, level with the outline's top, so no name covers the piece.
 */
function Marked({
  marks,
  height,
  children,
}: {
  marks: readonly Mark[];
  height: number | undefined;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<(Box & { tagTop: number })[]>([]);
  useEffect(() => {
    const el = frame.current;
    if (!el || marks.length === 0) return undefined;
    const measure = () => {
      const base = el.getBoundingClientRect();
      const found: Box[] = [];
      for (const m of marks) {
        el.querySelectorAll(m.selector).forEach((f, i) => {
          const r = f.getBoundingClientRect();
          // Only what shows in the frame, cut to it.
          const top = Math.max(r.top, base.top);
          const bottom = Math.min(r.bottom, base.bottom);
          const left = Math.max(r.left, base.left);
          const right = Math.min(r.right, base.right);
          if (bottom - top < 6 || right - left < 6) return;
          found.push({
            key: `${m.part}${m.selector}${String(i)}`,
            part: m.part,
            left: left - base.left,
            top: top - base.top,
            width: right - left,
            height: bottom - top,
          });
        });
      }
      found.sort((x, y) => x.top - y.top);
      // The names in the column: at their outline's top, pushed down when they would overlap.
      let next = 0;
      setBoxes(
        found.map((f) => {
          const tagTop = Math.max(f.top, next);
          next = tagTop + TAG_H + 2;
          return { ...f, tagTop };
        }),
      );
    };
    // After the fold animations and the stories' own scrolling.
    const timer = setTimeout(measure, 600);
    return () => clearTimeout(timer);
  }, [marks]);
  return (
    <div className="relative" style={{ width: W + GUTTER }}>
      <div
        ref={frame}
        className="overflow-hidden border border-hairline bg-[var(--page,var(--bg))]"
        style={{ width: W, ...(height ? { height } : {}) }}
      >
        {children}
      </div>
      {boxes.map((b) => (
        <div key={b.key} className="pointer-events-none absolute inset-0 z-50">
          <div
            className="absolute box-border border-2 border-solid"
            style={{
              left: b.left,
              top: b.top,
              width: b.width,
              height: b.height,
              borderColor: PART_COLOUR[b.part],
            }}
          />
          <span className="absolute" style={{ left: W + 8, top: b.tagTop }}>
            <Tag part={b.part} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** The three names, in their colours: the key to the outlines in the frames. */
function Key() {
  const parts: [Part, string][] = [
    ["Section header", "the row that starts one person's or one team's block"],
    [
      "Group header",
      "a row that starts a group of rows inside a section (“In progress”, “Development”)",
    ],
    ["Row label", "the left cell of one row of bars or cards"],
  ];
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-meta">
      {parts.map(([part, text]) => (
        <li key={part} className="flex items-center gap-2">
          <Tag part={part} />
          <span className="text-fg-muted">{text}</span>
        </li>
      ))}
    </ul>
  );
}

// The real pieces, from their own stories.
const person = composeStories(personStories);
const section = composeStories(sectionStories);
const people = composeStories(peopleStories);
const shared = composeStories(sharedStories);
const lane = composeStories(laneLabelStories);
const teams = composeStories(teamsStories);
const row = composeStories(rowStories);

const sel = (...classes: (string | undefined)[]) =>
  classes.map((c) => `.${c ?? "missing"}`).join("");

// The parts of each board, by the classes of the real components.
const TIMELINE_SECTION: Mark = { part: "Section header", selector: sel(personCss.head) };
const TIMELINE_GROUP: Mark = { part: "Group header", selector: sel(sectionCss.head) };
const TIMELINE_ROW: Mark = { part: "Row label", selector: sel(rowCss.label) };
const PEOPLE_SECTION: Mark = {
  part: "Section header",
  selector: sel(peopleCss.rail, peopleCss.sectionRow),
};
const PEOPLE_GROUP: Mark = {
  part: "Group header",
  selector: `${sel(peopleCss.rail)}:not(${sel(peopleCss.sectionRow)}, ${sel(peopleCss.sprintsRow)})`,
};
const PEOPLE_TEAM: Mark = { part: "Section header", selector: sel(peopleCss.teamCell) };
const LANE_LABEL: Mark = { part: "Row label", selector: sel(laneLabelCss.label) };
const SHARED_SECTION: Mark = {
  part: "Section header",
  selector: `${sel(sharedCss.person)} > ${sel(sharedCss.row)}`,
};
const SHARED_ROW: Mark = { part: "Row label", selector: sel(sharedCss.subLb) };

/** Several LaneLabel states side by side, each in its 300 px column. */
function LaneLabels() {
  return (
    <div className="flex flex-col gap-2 p-2">
      <lane.Folded />
      <lane.Person />
      <lane.WithStats />
      <lane.WithProgress />
    </div>
  );
}

// ---------------------------------------------------------------- Role 3a: Section headers and Group headers

const HEAD_HEADS = [
  "S1 · Section header, Sprint timeline (PersonSection)",
  "S2 · Section header, By person (PeopleBoard row)",
  "S3 · Section header, By team (PeopleBoard TeamBand)",
  "S4 · Section header, Members capacity (SharedCapacity/PersonSection)",
  "G1 · Group header, Sprint timeline (TimelineSection)",
  "G2 · Group header, By team and By person (PeopleBoard row)",
];
const HEAD_ROWS: [string, ...string[]][] = [
  [
    "Starts",
    "a person (Whole team)",
    "a person; By team, the “Team sprints” line (24 px)",
    "a team (the column at the left)",
    "a person",
    "In progress, Done, Waiting for review…",
    "an activity (Development, Testing…)",
  ],
  [
    "Height",
    "40 → 40 (--space-6 + --space-4)",
    "40 (SECTION_H in PeopleBoard.tsx)",
    "spans its rows; one line below 96 (SHORT_TEAM_H)",
    "60 (--space-6 × 2 + --space-3) ✓",
    "36 → 36 (--space-6 + --space-3)",
    "32 (GROUP_H); inner 22 → 24 (--space-6)",
  ],
  [
    "Name",
    "sans 13/18 600, −0.01em (body) ✓",
    "display 13 / 18 → 13/18 (group) 600",
    "display 13 / 17 → 13/18 (group) 600, 2 lines",
    "sans 12/16 600 (meta) ✓",
    "mono 11/14 600, UPPERCASE, +0.08em → caption 11/14",
    "display 11 / 16 600, UPPERCASE, +0.04em",
  ],
  [
    "Colour",
    "fg",
    "fg",
    "fg",
    "fg",
    "muted; In progress link, Done success",
    "muted; warning when “No activity”",
  ],
  [
    "Lead",
    "chevron 14 in the person's colour + avatar md (22)",
    "caret ▸▾ 10 px text → glyph 14",
    "TeamBadge md",
    "avatar md (22); Days off… and chevron buttons at the right",
    "chevron glyph 14, rotates",
    "caret ▸▾ 10 px text → glyph 14",
  ],
  [
    "Count / sub",
    "count 12/16 muted; summary 12 / 40 in the lane → 12/16 (meta); teams",
    "sub caption, subtle",
    "count caption, muted",
    "team badges sm, ▲/▽ 10.5 (badge)",
    "summary sans 11/14 muted (caption) ✓",
    "sub caption, subtle",
  ],
  [
    "Background",
    "fg 5 % band, opaque",
    "fg 4 % tint, hairline-strong top",
    "team colour 8 % + 4 px bar (→ --space-1) in team colour",
    "page; fg 2 % when open; hairline bottom",
    "none (sits on the page)",
    "fg 2 % tint, hairline top; hover raised-hover",
  ],
  [
    "Padding, gap",
    "0 12 0 gutter; gap 6 ✓",
    "0 8 0 12; gap 8 ✓",
    "8 8 8 12; gap 4 ✓",
    "0 12; gap 6 ✓",
    "14 → 12 top, 6 bottom; gap 10 → 8",
    "0 8 0 12; gap 8 ✓",
  ],
  [
    "Rows under it",
    "indented 24 under a 2 px rail in the person's colour",
    "flush",
    "beside it",
    "team rows, padded 28",
    "flush",
    "flush",
  ],
  [
    "Folds",
    "the whole header (Enter, Space, ←, →)",
    "the whole row",
    "—",
    "the name button and the chevron button",
    "the title button",
    "the whole row",
  ],
  [
    "Over the days",
    "day bands, OFF tabs (hang 7 → 8 px), summary, now line",
    "thick load meters, sprint starts",
    "—",
    "day bars, target line, days-off bands",
    "—",
    "load meters",
  ],
];

/** Role 3a: Section headers and Group headers, on every board. */
export const Headers: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <Key />
      <Sizes heads={HEAD_HEADS} rows={HEAD_ROWS} />
      <Piece
        letter="S1 + G1"
        name="Sprint timeline, Whole team: one person open"
        boards="Sprint timeline"
        height={420}
        marks={[TIMELINE_SECTION, TIMELINE_GROUP, TIMELINE_ROW]}
      >
        <person.Open />
      </Piece>
      <Piece
        letter="S1"
        name="Sprint timeline: people folded"
        boards="Sprint timeline"
        marks={[TIMELINE_SECTION]}
      >
        <person.Folded />
        <person.FoldedWithDaysOff />
      </Piece>
      <Piece
        letter="G1"
        name="Sprint timeline: Done, Waiting for review"
        boards="Sprint timeline"
        marks={[TIMELINE_GROUP]}
      >
        <section.Done />
        <section.Waiting />
      </Piece>
      <Piece
        letter="S2"
        name="Capacity planner, By person: people folded"
        boards="Capacity planner › By person"
        height={220}
        marks={[PEOPLE_SECTION, LANE_LABEL]}
      >
        <people.FoldedPerson />
      </Piece>
      <Piece
        letter="G2"
        name="Capacity planner: activities"
        boards="Capacity planner › By team, By person"
        height={400}
        marks={[PEOPLE_GROUP, LANE_LABEL]}
      >
        <people.FoldedActivity />
      </Piece>
      <Piece
        letter="S3 + G2"
        name="Capacity planner, By team: the team column"
        boards="Capacity planner › By team"
        height={360}
        marks={[PEOPLE_TEAM, PEOPLE_SECTION, PEOPLE_GROUP, LANE_LABEL]}
      >
        <people.TeamColumnTall />
      </Piece>
      <Piece
        letter="S4"
        name="Capacity planner, Members capacity: people, two open"
        boards="Capacity planner › Members capacity"
        height={440}
        marks={[SHARED_SECTION, SHARED_ROW]}
      >
        <shared.LanesOpen />
      </Piece>
    </div>
  ),
};

// ---------------------------------------------------------------- Role 3b: Row labels

const LABEL_HEADS = [
  "R1 · Row label, Release planner and By team / By person (LaneLabel)",
  "R2 · Row label, Members capacity (SharedCapacity/PersonLane)",
  "R3 · Row label, Sprint timeline (TimelineRow)",
];
const LABEL_ROWS: [string, ...string[]][] = [
  [
    "Its row",
    "a team (Release planner); a person or a pool of items (Capacity planner)",
    "one of a person's teams",
    "a work item or a pull request",
  ],
  [
    "Height",
    "as tall as its row; the content sticks under the axis",
    "min 30 (--space-6 + --space-1.5) ✓",
    "normal 48 → 48 (--space-6 × 2), PR 54 → 56; compact 28 (--row)",
  ],
  [
    "Name",
    "sans 13 600 (title size), no line height → 13/18",
    "the team's TeamBadge (default size), no name text",
    "title sans 13/18 400 (body); strong 600",
  ],
  [
    "Lead",
    "caret ▸▾ 10 px text (→ glyph 14) when it folds; avatar sm (20) for a person",
    "—",
    "type badge with the id; chevron 14 when it has children",
  ],
  [
    "Lines under the name",
    "sub, stats and lines 11.5 → 12/16 (meta) muted; team badges sm; numbers mono 500",
    "team days off caption, muted",
    "line 1 (badges, state, meta) 12/16 (meta) muted; your move in link 500",
  ],
  ["Gap between lines", "3 → 2 or 4", "6 (one line)", "normal 3 → 2 or 4; compact one line, gap 6"],
  ["Padding", "12 10 → 8 12 12", "0 12 0 28 (--space-6 + --space-1)", "0 12 0 gutter + 4"],
  [
    "Extras",
    "progress bar 64 × 4, radius 2 (→ --radius-2xs); “Show more” compact button",
    "—",
    "hover tint fg 8 %; flash bar 5 → 4 px",
  ],
  [
    "Background",
    "none: it lies on the board's label strip",
    "opaque, fg 2 %; hairline-strong right",
    "none: the frosted pinned strip behind",
  ],
  ["Folds", "the name button with its caret", "—", "the whole label (Enter, Space, ←, →)"],
];

/** Role 3b: Row labels, on every board. */
export const Labels: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <Key />
      <Sizes heads={LABEL_HEADS} rows={LABEL_ROWS} />
      <Piece
        letter="R1"
        name="LaneLabel alone: folds, person, stats, progress"
        boards="Release planner; Capacity planner › By team, By person"
        marks={[LANE_LABEL]}
      >
        <LaneLabels />
      </Piece>
      <Piece
        letter="R1"
        name="Release planner: team rows"
        boards="Release planner"
        height={360}
        marks={[LANE_LABEL]}
      >
        <teams.Unfolded />
      </Piece>
      <Piece
        letter="R2"
        name="Members capacity: a person's team rows"
        boards="Capacity planner › Members capacity"
        height={440}
        marks={[SHARED_ROW]}
      >
        <shared.LanesOpen />
      </Piece>
      <Piece
        letter="R3"
        name="Sprint timeline: normal, two lines, pull request, with children"
        boards="Sprint timeline"
        marks={[TIMELINE_ROW]}
      >
        <row.Normal />
        <row.TwoLineItem />
        <row.PullRequest />
        <row.Collapsed />
      </Piece>
      <Piece
        letter="R3"
        name="Sprint timeline: compact"
        boards="Sprint timeline"
        marks={[TIMELINE_ROW]}
      >
        <row.Compact />
        <row.TwoLineCompact />
        <row.CollapsedCompact />
      </Piece>
    </div>
  ),
};
