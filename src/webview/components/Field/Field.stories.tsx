import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { CheckboxField, RadioField, SwitchField } from "./ChoiceFields.tsx";
import { Field, FieldGroup } from "./Field.tsx";

const meta = {
  title: "Primitives/Field",
  component: Field,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 300 },
  },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Fields: Story = {
  args: { id: "x", label: "x", children: null },
  render: () => (
    <FieldGroup>
      <TextField label="Name" hint="As it shows on the board." />
      <TextField label="Name" error="Enter a name." />
      <TextField label="Name" disabled defaultValue="Ada" />
    </FieldGroup>
  ),
};

export const Checkbox: Story = {
  args: { id: "x", label: "x", children: null },
  render: () => {
    const [on, setOn] = useState(true);
    return (
      <FieldGroup>
        <CheckboxField label="Show closed items" checked={on} onCheckedChange={setOn} />
        <CheckboxField label="Show closed items" hint="Includes removed." checked={false} />
        <CheckboxField label="Show closed items" error="Choose at least one." checked={false} />
        <CheckboxField label="Show closed items" disabled checked />
      </FieldGroup>
    );
  },
};

export const Switch: Story = {
  args: { id: "x", label: "x", children: null },
  render: () => {
    const [on, setOn] = useState(true);
    return (
      <FieldGroup>
        <SwitchField label="Auto refresh" checked={on} onCheckedChange={setOn} />
        <SwitchField label="Auto refresh" hint="Every 5 minutes." checked={false} />
        <SwitchField label="Auto refresh" error="Sign in first." checked={false} />
        <SwitchField label="Auto refresh" disabled checked />
      </FieldGroup>
    );
  },
};

export const Radio: Story = {
  args: { id: "x", label: "x", children: null },
  render: () => {
    const [v, setV] = useState("week");
    const options = [
      { value: "week", label: "Week" },
      { value: "sprint", label: "Sprint", hint: "Matches the iteration." },
      { value: "month", label: "Month", disabled: true },
    ];
    return (
      <FieldGroup>
        <RadioField label="Range" options={options} value={v} onValueChange={setV} />
        <RadioField label="Range" options={options} value="" hint="Pick one." />
        <RadioField label="Range" options={options} value="" error="Pick a range." />
        <RadioField label="Range" options={options} value="week" disabled />
      </FieldGroup>
    );
  },
};
