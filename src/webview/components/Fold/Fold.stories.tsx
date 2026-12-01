import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Fold } from "./Fold.tsx";
import f from "./FoldStory.module.css";

const meta = {
  title: "Layout/Fold",
  component: Fold,
  args: { open: true, children: null },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof Fold>;
export default meta;
type Story = StoryObj<typeof meta>;

const Rows = () => (
  <ul className={f.rows}>
    <li>Task 1</li>
    <li>Task 2</li>
  </ul>
);

/** A card-like frame whose header opens and closes the fold. */
function Framed({ initial }: { initial: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div className={f.frame}>
      <button
        type="button"
        className={f.head}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "Hide" : "Show"} 2 tasks
      </button>
      <Fold open={open}>
        <Rows />
      </Fold>
    </div>
  );
}

export const Open: Story = { render: () => <Framed initial /> };
/** Folded: only the header is drawn. */
export const Closed: Story = { render: () => <Framed initial={false} /> };
/** Click the header to open and close. */
export const Toggle: Story = { render: () => <Framed initial={false} /> };
