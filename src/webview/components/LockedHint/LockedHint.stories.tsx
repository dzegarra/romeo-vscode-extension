import type { Meta, StoryObj } from "@storybook/react-vite";
import { useLayoutEffect, useRef, useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { LockedHint, type LockedHintProps } from "./LockedHint.tsx";

/** The hint at a point of its frame; `edge` puts the point against the right edge of the window. */
function Open({ edge, ...args }: LockedHintProps & { edge?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const box = frame.current!.getBoundingClientRect();
    setPoint({ x: edge ? window.innerWidth - 4 : box.left + 24, y: box.top + 24 });
  }, [edge]);
  return (
    <div ref={frame} style={{ width: 300, height: 110 }}>
      <LockedHint {...args} point={point} />
    </div>
  );
}

const meta = {
  title: "Planner/LockedHint",
  component: LockedHint,
  render: (args) => <Open {...args} />,
  args: {
    point: null,
    open: true,
    duration: Number.POSITIVE_INFINITY,
    onEdit: () => {},
    onClose: () => {},
  },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof LockedHint>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Shown: Story = {};
export const NearEdge: Story = { render: (args) => <Open {...args} edge /> };
