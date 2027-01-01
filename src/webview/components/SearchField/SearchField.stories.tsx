import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { SearchChip } from "./SearchChip.tsx";
import { SearchField, type SearchFieldProps } from "./SearchField.tsx";
import { SearchMatches } from "./SearchMatches.tsx";

/** Holds the typed text, so a story can be typed in. */
function Typed(props: SearchFieldProps) {
  const [value, setValue] = useState(props.value ?? "");
  return <SearchField {...props} value={value} onValueChange={setValue} />;
}

const nothing = () => undefined;
const meta = {
  title: "Controls/SearchField",
  component: SearchField,
  decorators: [width(280)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
  args: { label: "Search work items" },
  render: (args) => <Typed {...args} />,
} satisfies Meta<typeof SearchField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithText: Story = { args: { value: "saved card" } };
export const LabelAndHint: Story = { args: { hideLabel: false, hint: "Id or title." } };
export const ErrorState: Story = { args: { value: "zzz", error: "No match for “zzz”." } };
export const Disabled: Story = { args: { value: "saved", disabled: true } };
export const Compact: Story = { args: { compact: true } };
export const CompactWithText: Story = { args: { compact: true, value: "saved card" } };
export const CompactFocused: Story = {
  args: { compact: true },
  play: async ({ canvasElement }) => canvasElement.querySelector("input")?.focus(),
};
/** Examples typed and erased in turn. */
export const Examples: Story = {
  args: { placeholder: ["#16", "Pay with a saved card", "feature/16-store-cards"] },
};
export const CompactExamples: Story = { args: { ...Examples.args!, compact: true } };
export const WithChip: Story = {
  args: {
    compact: true,
    active: true,
    placeholder: "",
    start: <SearchChip icon="link">#60295</SearchChip>,
  },
};
/** A search that filters a list: no arrows. */
export const NoMatch: Story = {
  args: {
    compact: true,
    value: "refund",
    end: <SearchMatches result={{ count: 0, position: 0, undrawn: false }} />,
  },
};
export const WithMatches: Story = {
  args: {
    compact: true,
    active: true,
    value: "saved",
    end: (
      <SearchMatches
        result={{ count: 12, position: 3, undrawn: false }}
        onNext={nothing}
        onPrevious={nothing}
      />
    ),
  },
};
