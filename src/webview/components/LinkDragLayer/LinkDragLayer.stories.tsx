import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PlanCardItem } from "../PlanCardItem/PlanCardItem.tsx";
import { LinkDragLayer, type LinkDragState } from "./LinkDragLayer.tsx";

const item = (id: number, title: string): PlanItemModel => ({
  level: "requirement",
  id,
  title,
  type: T.Pbi,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  activity: "FE",
  effort: "3d",
});

/** Two cards in a 300 px column; the layer is fixed, so the line is placed from the stage's top left. */
function Stage({ build, lit }: { build: (x: number, y: number) => LinkDragState; lit?: boolean }) {
  const [state, setState] = useState<LinkDragState>();
  useEffect(() => {
    const stage = document.getElementById("link-drag-stage");
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    setState(build(r.left, r.top));
  }, [build]);
  return (
    <div id="link-drag-stage" style={{ display: "grid", gap: 40, padding: "0 10px" }}>
      <div style={{ width: 200 }}>
        <PlanCardItem model={item(1042, "Pay with a saved card")} />
      </div>
      <div style={{ width: 200, justifySelf: "end" }} {...(lit ? { "data-link-target": "" } : {})}>
        <PlanCardItem model={item(1077, "Total drops the cents on a refund")} />
      </div>
      <LinkDragLayer drag={state} />
    </div>
  );
}

const meta = {
  title: "Cards/LinkDragLayer",
  component: LinkDragLayer,
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof LinkDragLayer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Over a target: the line is blue and the card is lit. */
export const OverTarget: Story = {
  args: { drag: undefined },
  render: () => (
    <Stage
      lit
      build={(x, y) => ({ x0: x + 210, y0: y + 23, x: x + 150, y: y + 109, target: 1077 })}
    />
  ),
};
/** Over nothing: the line stays in the text colour. */
export const OverNothing: Story = {
  args: { drag: undefined },
  render: () => <Stage build={(x, y) => ({ x0: x + 210, y0: y + 23, x: x + 230, y: y + 80 })} />,
};
/** The board scrolls while the pointer rests at the edge: the line still follows the pointer, in viewport pixels. */
export const Scrolling: Story = {
  args: { drag: undefined },
  render: () => (
    <Stage
      lit
      build={(x, y) => ({ x0: x + 210, y0: y + 23, x: x + 120, y: y + 120, target: 1077 })}
    />
  ),
};
