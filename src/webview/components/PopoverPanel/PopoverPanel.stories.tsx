import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { PopoverPanel } from "./PopoverPanel.tsx";
import s from "./PopoverPanelStories.module.css";

const meta = {
  title: "Controls/PopoverPanel",
  component: PopoverPanel,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 360, width: 440 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PopoverPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo({ rows }: { rows: number }) {
  const [open, setOpen] = useState(true);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={trigger} variant="secondary" expanded={open} onClick={() => setOpen(!open)}>
        Options
      </Button>
      <PopoverPanel
        open={open}
        onOpenChange={setOpen}
        anchor={trigger}
        label="Options"
        className={s.demo}
        header={<b>Header stays</b>}
        footer={<span>Footer stays</span>}
      >
        {Array.from({ length: rows }, (_, i) => (
          <p key={i} style={{ margin: 0 }}>
            Row {i + 1}
          </p>
        ))}
      </PopoverPanel>
    </>
  );
}

export const Short: Story = { render: () => <Demo rows={3} />, args: {} as never };

/** More rows than fit: the header and the footer stay, the body scrolls. */
export const Scrolling: Story = { render: () => <Demo rows={60} />, args: {} as never };
