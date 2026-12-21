import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { Modal } from "./Modal.tsx";

const meta = {
  title: "Controls/Modal",
  component: Modal,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
} satisfies Meta<typeof Modal>;
export default meta;
type Story = StoryObj<typeof meta>;

const buttons = (
  <>
    <Button variant="secondary">Cancel</Button>
    <Button variant="primary">Save</Button>
  </>
);

const lines = Array.from({ length: 40 }, (_, i) => (
  <p key={i} style={{ margin: "0 0 var(--space-2)" }}>
    Line {i + 1} of a long body: only this part scrolls.
  </p>
));

/** A title, a sentence and the buttons. */
export const Short: Story = {
  args: {
    title: "Discard unsaved changes?",
    description: "Your edits are dropped. Nothing was saved to Azure DevOps.",
    footer: buttons,
  },
};

/** The body scrolls; the title and the footer stay in the window. */
export const LongBody: Story = {
  args: { title: "A long list", description: "Forty lines.", children: lines, footer: buttons },
};

/** The same dialog in the light theme. */
export const Light: Story = {
  globals: { theme: "light" },
  args: Short.args!,
};

/** The same dialog in the dark theme. */
export const Dark: Story = {
  globals: { theme: "dark" },
  args: Short.args!,
};
