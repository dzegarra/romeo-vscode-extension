import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import type { DrawnArrow } from "../../../core/planner/arrows.ts";
import type { Rect } from "../../../core/planner/layout.ts";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PlanCard } from "../PlanCard/PlanCard.tsx";
import { componentDocs } from "../storyFrames.tsx";
import { PreviewLayer } from "./PreviewLayer.tsx";

const card: PlanItemModel = {
  level: "requirement",
  id: 1042,
  title: "Pay with a saved card",
  type: T.Pbi,
  category: "Proposed",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  effort: "3d",
  who: "User 2",
};

const box = (x: number, y: number): Rect => ({ x, y, w: 140, h: 48 });
const from = box(20, 40);
const to = box(300, 40);
const removed: DrawnArrow = {
  key: "a",
  kind: "late",
  d: "M 450 140 L 200 140 L 200 72 L 160 72",
  lx: 0,
  ly: 0,
  ids: "item:1042",
  tip: "",
  x0: 0,
  x1: 450,
  y0: 0,
  y1: 140,
};
const size = { width: 480, height: 200 };

/** The board under the layer: the card where the plan would have it. */
const withCard = (place: Rect) => [
  (Story: () => React.ReactNode) => (
    <div style={{ position: "relative", ...size }}>
      <div style={{ position: "absolute", left: place.x, top: place.y }}>
        <PlanCard model={{ ...card, width: place.w }} />
      </div>
      {Story()}
    </div>
  ),
];

const meta = {
  title: "Planner/PreviewLayer",
  component: PreviewLayer,
  args: {
    overlay: {
      ...size,
      frames: [to],
      ghost: { model: card, rect: from },
      move: { from, to },
      removed: [],
    },
  },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof PreviewLayer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const MoveInTheLane: Story = { decorators: withCard(to) };
export const MoveToAnotherFeature: Story = {
  decorators: withCard(box(300, 130)),
  args: {
    overlay: {
      ...size,
      frames: [box(300, 130)],
      ghost: { model: card, rect: from },
      move: { from, to: box(300, 130) },
      removed: [],
    },
  },
};
export const DatesStretched: Story = {
  decorators: withCard(to),
  args: {
    overlay: {
      ...size,
      frames: [to],
      ghost: { model: card, rect: from },
      move: { from, to },
      removed: [],
      extension: { x: 240, y: 24, w: 220, h: 88 },
    },
  },
};
export const ArrowRemoved: Story = {
  decorators: withCard(to),
  args: {
    overlay: {
      ...size,
      frames: [to],
      ghost: { model: card, rect: from },
      move: { from, to },
      removed: [removed],
    },
  },
};
export const ChangeOfPerson: Story = {
  decorators: withCard(from),
  args: { overlay: { ...size, frames: [from], removed: [] } },
};
