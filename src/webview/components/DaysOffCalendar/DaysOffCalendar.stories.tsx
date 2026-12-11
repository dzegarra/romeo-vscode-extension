import type { Meta, StoryObj } from "@storybook/react-vite";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "../../planner/sharedFixtures.ts";
import { calendarMonths } from "../SharedCapacity/model.ts";
import { componentDocs } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { DaysOffCalendar } from "./DaysOffCalendar.tsx";

const d = (iso: string): Day => parseDay(iso) as Day;
const XMAS = { start: "2026-12-24", end: "2027-01-01" };
const model = (list?: { start: string; end: string }[]) =>
  buildSharedModel({
    data: SHARED_DATA,
    today: SHARED_TODAY,
    releaseEnd: SHARED_RELEASE_END,
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    ...(list ? { daysOff: { you: list } } : {}),
  });
const props = (list?: { start: string; end: string }[]) => {
  const m = model(list);
  const bands = m.people.find((p) => p.id === "you")?.off ?? [];
  return {
    person: "You",
    span: "Dec 10 – Feb 19, all teams",
    months: calendarMonths({ from: m.from, to: m.to, today: m.today, bands }),
    bands,
    daysText: (b: { start: number; end: number }) => `${String(b.end - b.start)} days`,
  };
};

const meta = {
  title: "Layout/DaysOffCalendar",
  component: DaysOffCalendar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
} satisfies Meta<typeof DaysOffCalendar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** At rest: the days off read, Jan 11 – 15 in Team A only (a dot on each of its days). */
export const Default: Story = { args: props() };

/** A range selected: the footer names it, its problem, and offers Remove. */
export const RangeSelected: Story = { args: { ...props(), initialSelected: 1 } };

/** Edits held: Jan 21 – 22 added (accent), Jan 11 – 15 taken off (dashed). */
export const EditsHeld: Story = {
  args: props([XMAS, { start: "2027-01-21", end: "2027-01-22" }]),
};

/** A drag across days in progress. */
export const Dragging: Story = {
  args: { ...props(), initialDrag: { from: d("2027-01-26"), to: d("2027-01-28") } },
};

/** A release of eight months: three months per line, the rest wrap and scroll inside the popover. */
export const LongRelease: Story = {
  args: (() => {
    const p = props();
    const m = model();
    return {
      ...p,
      span: "Dec 10 – Jul 9, all teams",
      months: calendarMonths({ from: m.from, to: m.from + 210, today: m.today, bands: p.bands }),
    };
  })(),
};
