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

/** The content fits: no thumb. */
export const ScrollNone: Story = {
  render: () => (
    <SidebarView>
      <ViewState kind="loading" />
    </SidebarView>
  ),
};

/** The content overflows: the overlay thumb shows at the right edge, the width is unchanged. */
export const ScrollOverflow: Story = {
  render: () => (
    <SidebarView>
      {Array.from({ length: 40 }, (_, n) => (
        <p key={n} style={{ margin: 0 }}>
          A line of content to make the page scroll ({n + 1})
        </p>
      ))}
    </SidebarView>
  ),
};
