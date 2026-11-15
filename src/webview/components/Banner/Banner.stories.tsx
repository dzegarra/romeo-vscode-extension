import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { BANNERS } from "../../../../design/data.ts";
import { Banner } from "./Banner.tsx";

const meta = {
  title: "Feedback/Banner",
  component: Banner,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof Banner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Throttled: Story = { args: BANNERS.throttled };
export const Stale: Story = { args: BANNERS.stale };
