import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { IterationPicker } from "../IterationPicker/IterationPicker.tsx";
import { TimelineHeader } from "./TimelineHeader.tsx";

const meta = {
  title: "Layout/TimelineHeader",
  component: TimelineHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 0 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 1036 }}>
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
const picker = <IterationPicker iterations={iterations} open={false} />;
const zoom = (
  <>
    <Button variant="icon" icon="zoom-out" label="Zoom out (Ctrl + wheel)" />
    <Button variant="icon" icon="zoom-in" label="Zoom in (Ctrl + wheel)" />
    <Button variant="icon" icon="zoom-reset" label="Reset zoom (100 %)" disabled />
  </>
);

export const Normal: Story = {
  args: {
    picker,
    density: "normal",
    zoom,
    onLegend: () => {},
    onCollapseAll: () => {},
    onOptions: () => {},
  },
};

export const Compact: Story = { args: { ...Normal.args, density: "compact" } };

const zoomOff = (
  <>
    <Button variant="icon" icon="zoom-out" label="Zoom out (Ctrl + wheel)" disabled />
    <Button variant="icon" icon="zoom-in" label="Zoom in (Ctrl + wheel)" disabled />
    <Button variant="icon" icon="zoom-reset" label="Reset zoom (100 %)" disabled />
  </>
);

export const Loading: Story = { args: { ...Normal.args, loading: true, zoom: zoomOff } };

export const CollapseAll: Story = { args: { ...Normal.args, onCollapseAll: () => {} } };
