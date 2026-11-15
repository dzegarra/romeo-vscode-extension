import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import { TypeMarker } from "./TypeMarker.tsx";

const meta = {
  title: "Markers/TypeMarker",
  component: TypeMarker,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof TypeMarker>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The types of the four system processes and of an inherited one (Spike, Initiative). */
export const AllTypes: Story = {
  args: { type: T.Pbi },
  render: () => (
    <>
      {Object.values(T).map((t) => (
        <TypeMarker key={t.name} type={t} />
      ))}
    </>
  ),
};
export const ProductBacklogItem: Story = {
  args: { type: T.Pbi },
  parameters: { boardsUI: { hide: true } },
};
