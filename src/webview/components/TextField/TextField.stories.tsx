import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { FieldGroup } from "../Field/Field.tsx";
import { DateField } from "./DateField.tsx";
import { NumberField, SearchField, TextareaField, TextField } from "./TextField.tsx";

const meta = {
  title: "Primitives/TextField",
  component: TextField,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 260 },
  },
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { label: "Title", placeholder: "Add a title" } };
export const Hint: Story = { args: { label: "Title", hint: "Shown on the card." } };
export const ErrorState: Story = {
  args: { label: "Title", defaultValue: "", error: "Enter a title." },
};
export const Disabled: Story = {
  args: { label: "Title", defaultValue: "Sprint 4", disabled: true },
};
export const ReadOnly: Story = { args: { label: "Id", defaultValue: "AB#1234", readOnly: true } };
export const Compact: Story = {
  args: { label: "Filter", hideLabel: true, compact: true, placeholder: "Filter" },
};

export const Search: StoryObj = {
  render: () => {
    const [v, setV] = useState("");
    return (
      <FieldGroup>
        <SearchField label="Search work items" value={v} onValueChange={setV} />
        <SearchField label="Search (toolbar)" compact />
        <SearchField label="Search" hideLabel={false} hint="Press / to focus." />
        <SearchField label="Search" disabled />
      </FieldGroup>
    );
  },
};

export const Number: StoryObj = {
  render: () => {
    const [v, setV] = useState<number | null>(8);
    return (
      <FieldGroup>
        <NumberField label="Hours per day" value={v} onValueChange={setV} min={0} max={24} />
        <NumberField label="Hours" hint="Whole hours." value={v} onValueChange={setV} />
        <NumberField label="Hours" error="Enter 0 to 24." value={null} onValueChange={setV} />
        <NumberField label="Hours (toolbar)" compact value={v} onValueChange={setV} />
        <NumberField label="Hours" disabled value={v} onValueChange={setV} />
      </FieldGroup>
    );
  },
};

export const TextareaStates: StoryObj = {
  render: () => (
    <FieldGroup>
      <TextareaField label="Notes" placeholder="Add notes" />
      <TextareaField label="Notes" hint="Shown on the card." defaultValue="Retry on 5xx." />
      <TextareaField label="Notes" defaultValue="" error="Enter a note." />
      <TextareaField label="Notes" defaultValue="Locked" disabled />
      <TextareaField label="Notes" defaultValue="Set by the process." readOnly />
    </FieldGroup>
  ),
};

export const Dates: StoryObj = {
  render: () => {
    const [start, setStart] = useState<Date | null>(new Date(2026, 11, 16));
    const [end, setEnd] = useState<Date | null>(new Date(2026, 11, 10));
    return (
      <FieldGroup>
        <DateField label="Start" value={start} onValueChange={setStart} />
        <DateField
          label="End"
          value={end}
          onValueChange={setEnd}
          error={start && end && end < start ? "End is before start." : undefined}
        />
        <DateField label="Compact" compact value={start} onValueChange={setStart} />
        <DateField label="Disabled" disabled value={start} onValueChange={() => {}} />
      </FieldGroup>
    );
  },
};
