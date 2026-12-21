import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Marked } from "./Marked.tsx";
import { PickerGroup, PickerRow } from "./PickerParts.tsx";
import { PickerPopover } from "./PickerPopover.tsx";

const meta = {
  title: "Controls/PickerPopover",
  component: PickerPopover,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 360, width: 440 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PickerPopover>;
export default meta;
type Story = StoryObj<typeof meta>;

const NAMES = ["Iris Mendel", "Tom Reyes", "Maya Okafor", "Sam Ortega", "Hugo Lambert"];

function Demo({ open: start, compact }: { open: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(start);
  const [query, setQuery] = useState("");
  const [ticked, setTicked] = useState<string[]>(["Tom Reyes"]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = NAMES.filter((n) => words.every((w) => n.toLowerCase().includes(w)));
  return (
    <PickerPopover
      compact={compact}
      open={open}
      onOpenChange={setOpen}
      text="People"
      count={ticked.length}
      label="People"
      filterLabel="Filter people"
      query={query}
      onQueryChange={setQuery}
      empty={shown.length === 0 && "Nobody matches."}
    >
      <PickerGroup title="People" count={shown.length}>
        {shown.map((n) => (
          <PickerRow
            key={n}
            checked={ticked.includes(n)}
            onCheckedChange={(on) => setTicked((t) => (on ? [...t, n] : t.filter((x) => x !== n)))}
            name={<Marked text={n} words={words} />}
            trailing={n === "Sam Ortega" ? "locked" : undefined}
            locked={n === "Sam Ortega"}
          />
        ))}
      </PickerGroup>
    </PickerPopover>
  );
}

export const Closed: Story = { render: () => <Demo open={false} />, args: {} as never };
/** `compact`: a 24 px trigger. */
export const Compact: Story = {
  render: () => <Demo open={false} compact />,
  args: {} as never,
};
export const Open: Story = { render: () => <Demo open />, args: {} as never };
