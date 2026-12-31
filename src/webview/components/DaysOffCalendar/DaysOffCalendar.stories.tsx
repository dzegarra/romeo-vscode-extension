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
import { cn } from "../../lib/cn.ts";
import { popover } from "../ui/popover/variants.ts";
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
  };
};

const meta = {
  title: "Layout/DaysOffCalendar",
  component: DaysOffCalendar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // The calendar is transparent: it sits on the popover's own surface.
  decorators: [
    (Story) => (
      <div className={cn(popover().surface(), "w-fit p-3")}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DaysOffCalendar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** At rest: the days off read, Jan 11 – 15 in Team A only (a dot on each of its days). */
export const Default: Story = { args: props() };

/** Toggles held: Jan 13 inside Jan 11 – 15 (back to a working day: dashed) and Jan 27 (now a day off: accent). */
export const TogglesHeld: Story = {
  args: { ...props(), initialToggled: [d("2027-01-13"), d("2027-01-27")] },
};

/** Days off and pending toggles over an edited list (accent where not applied, dashed where taken off). */
export const EditsHeld: Story = {
  args: props([XMAS, { start: "2027-01-21", end: "2027-01-22" }]),
};

/** A release of eight months: two show at a time, the arrows in the title page through them. */
export const LongRelease: Story = {
  args: (() => {
    const p = props();
    const m = model();
    return {
      ...p,
      span: "Dec 10 – Jul 9, all teams",
      months: calendarMonths({
        from: m.from,
        to: m.from + 210,
        today: m.today,
        bands: m.people.find((x) => x.id === "you")?.off ?? [],
      }),
    };
  })(),
};

/** The user's own calendar while none is connected (061/FR-001). */
export const CompareLink: Story = {
  args: { ...props(), person: "You", onCompareCalendar: () => undefined },
};
export const CompareLinkLight: Story = { ...CompareLink, globals: { theme: "light" } };
