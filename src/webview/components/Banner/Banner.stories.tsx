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
/** 025: team rule alerts on the Work tab; the hidden-by-filters count and Show only these. */
export const Alerts: Story = { args: BANNERS.alerts };
export const AlertsOne: Story = { args: BANNERS.alertsOne };
export const AlertsOnlyThese: Story = { args: BANNERS.alertsOnly };
export const AlertsResolved: Story = { args: BANNERS.alertsResolved };
/** 054: "· M snoozed" on its own, with a native tooltip. */
export const AlertsSnoozed: Story = { args: { ...BANNERS.alerts, text: "", snoozed: 2 } };
/** 054: after "(N hidden by filters)" with a middle dot. */
export const AlertsHiddenAndSnoozed: Story = { args: { ...BANNERS.alerts, snoozed: 2 } };
export const AlertsOneSnoozed: Story = {
  args: { ...BANNERS.alertsOnly, title: "1 work item needs attention", snoozed: 1 },
};
/** 054: nothing left to fix, only snoozed alerts. */
export const AlertsResolvedSnoozed: Story = { args: { ...BANNERS.alertsResolved, snoozed: 2 } };
