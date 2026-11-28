import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { VIEW_STATES } from "../../../../design/data.ts";
import { width } from "../storyFrames.tsx";
import { ViewState } from "./ViewState.tsx";

const meta = {
  title: "Feedback/ViewState",
  component: ViewState,
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: {
      layout: "row",
      gap: 12,
      padding: 0,
      align: "flex-start",
      each: true,
    },
  },
} satisfies Meta<typeof ViewState>;
export default meta;
type Story = StoryObj<typeof meta>;

const state = (kind: keyof typeof VIEW_STATES) => ({
  kind,
  ...VIEW_STATES[kind],
  actions: [...VIEW_STATES[kind].actions],
});
const hidden = { boardsUI: { hide: true } };

export const SignIn: Story = { args: { ...state("signIn"), focusFirst: true } };
export const IdentityNotAccepted: Story = {
  args: state("identityNotAccepted"),
};
export const Loading: Story = { args: { kind: "loading" }, parameters: hidden };
export const NoProject: Story = {
  args: state("noProject"),
  parameters: hidden,
};
export const PatRefused: Story = {
  args: state("patRefused"),
  parameters: hidden,
};
export const ProjectNotFound: Story = {
  args: state("projectNotFound"),
  parameters: hidden,
};
export const Offline: Story = { args: state("offline"), parameters: hidden };
export const SomethingWrong: Story = {
  args: state("error"),
  parameters: hidden,
};
export const NoTeam: Story = { args: state("noTeam"), parameters: hidden };
export const NoSprint: Story = { args: state("noSprint"), parameters: hidden };
