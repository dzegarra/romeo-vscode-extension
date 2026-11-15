import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { BANNERS } from "../../../../design/data.ts";
import { Banner } from "../Banner/Banner.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import { SidebarView } from "./SidebarView.tsx";

const meta = {
  title: "Layout/SidebarView",
  component: SidebarView,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof SidebarView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BannerAndState: Story = {
  render: () => (
    <SidebarView>
      <Banner {...BANNERS.stale} />
      <ViewState kind="loading" />
    </SidebarView>
  ),
};
