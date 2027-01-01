import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { IterationPicker } from "../IterationPicker/IterationPicker.tsx";
import { PeoplePicker } from "../PeoplePicker/PeoplePicker.tsx";
import { ScopeToggle } from "../ScopeToggle/ScopeToggle.tsx";
import f from "./TimelineHeaderFrame.module.css";
import { TimelineHeader } from "./TimelineHeader.tsx";
import { BoardZoom } from "../BoardZoom/BoardZoom.tsx";
import { BoardFilter } from "../BoardFilter/BoardFilter.tsx";
import { NO_MORE } from "../BoardFilter/filterFixtures.stories.ts";
import { FindBox } from "../FindBox/FindBox.tsx";

const meta = {
  title: "Layout/TimelineHeader",
  component: TimelineHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 0 },
  },
  decorators: [
    (Story) => (
      <div className={f.frame}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimelineHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

const iterations = [
  {
    id: "a7",
    name: "Sprint 7",
    team: "Web team",
    start: "2026-11-16",
    finish: "2026-11-27",
    current: true,
    chosen: true,
  },
];
const picker = <IterationPicker compact iterations={iterations} open={false} />;
const zoom = <BoardZoom percent={100} atMin={false} atMax={false} />;

export const Normal: Story = {
  args: {
    picker,
    density: "normal",
    zoom,
    onLegend: () => {},
    onOptions: () => {},
  },
};

export const Compact: Story = { args: { ...Normal.args, density: "compact" } };

export const Loading: Story = { args: { ...Normal.args, loading: true } };

/** Refresh is running over a drawn timeline: the arrows turn. */
export const Refreshing: Story = { args: { ...Normal.args, refreshing: true } };

/** The minimum zoom: − is disabled. */
export const ZoomAtMin: Story = {
  args: { ...Normal.args, zoom: <BoardZoom percent={50} atMin atMax={false} /> },
};

/** The zoom at its maximum: + is disabled. */
export const ZoomAtMax: Story = {
  args: { ...Normal.args, zoom: <BoardZoom percent={1000} atMin={false} atMax /> },
};

/** Legend and options open: their buttons are drawn pressed. */
export const PanelsOpen: Story = {
  args: { ...Normal.args, legendOpen: true, optionsOpen: true },
};

const people = (
  <PeoplePicker
    compact
    picker={{
      count: 4,
      teams: [
        { id: "t1", name: "Web team", projectId: "p1", ticked: true, state: "ready", members: 4 },
      ],
      people: [],
    }}
    open={false}
  />
);

/** Mine: the scope toggle first in the right-hand group, no People button. */
export const Mine: Story = {
  args: { ...Normal.args, scope: <ScopeToggle value="mine" /> },
};

/** Whole team: the scope toggle and the People button, nothing else added. */
export const WholeTeam: Story = {
  args: { ...Normal.args, scope: <ScopeToggle value="team" />, people },
};

/** Whole team, nobody chosen: the count is 0. */
export const WholeTeamNobody: Story = {
  args: {
    ...Normal.args,
    scope: <ScopeToggle value="team" />,
    people: <PeoplePicker compact picker={{ count: 0, teams: [], people: [] }} open={false} />,
  },
};

/** Not connected: the toggle is disabled, Mine. */
export const ScopeDisabled: Story = {
  args: {
    ...Normal.args,
    scope: <ScopeToggle value="mine" disabled disabledReason="Sign in to see the whole team" />,
  },
};

const search = (inUse: boolean, disabled = false) => (
  <>
    <FindBox
      value=""
      onChange={() => {}}
      onClear={() => {}}
      onEscape={() => {}}
      onNext={() => {}}
      onPrevious={() => {}}
      disabled={disabled}
    />
    <BoardFilter
      properties={[
        { id: "type", name: "Type", kind: "values" },
        { id: "tags", name: "Tags", kind: "values" },
      ]}
      filters={inUse ? [{ property: "tags", values: ["api"] }] : []}
      values={() => ({ rows: [{ key: "api", label: "api", count: 3 }], none: 2 })}
      onChange={() => {}}
      onClear={() => {}}
      onClearAll={() => undefined}
      more={NO_MORE}
      disabled={disabled}
    />
  </>
);

/** The search box and the Filter button, right of the pickers (062). */
export const WithFilter: Story = {
  args: { ...WholeTeam.args, search: search(false) },
};

/** One property in use: the button shows its number. */
export const WithFilterInUse: Story = {
  args: { ...WholeTeam.args, search: search(true) },
};

/** No work item yet: the button is disabled. */
export const WithFilterDisabled: Story = {
  args: { ...Normal.args, loading: true, search: search(false, true) },
};

/** A narrow tab (420 px at most): People and the tools (toggle first) wrap onto further lines. */
export const WholeTeamNarrow: Story = {
  args: { ...WholeTeam.args },
  decorators: [
    (Story) => (
      <div style={{ width: 420, maxWidth: "100%" }}>
        <Story />
      </div>
    ),
  ],
};
