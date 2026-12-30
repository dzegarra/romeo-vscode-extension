import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { PartCandidate } from "../../../core/planner/releaseFamily.ts";
import type { PartChoice, PartLine } from "../../../core/planner/releaseMove.ts";
import { typeOf } from "../ReleaseMoveDialog/releaseFixtures.stories.ts";
import { componentDocs } from "../storyFrames.tsx";
import { PartRow, type PartRowProps } from "./PartRow.tsx";
import readme from "./README.md?raw";

const AREA = "Shop\\Web";
const epic = (id: number, title: string, finished = false): PartCandidate => ({
  id,
  type: "Epic",
  title,
  teamValue: AREA,
  finished,
});

const EPICS = [
  epic(1210, "Checkout"),
  epic(1212, "Checkout"),
  epic(1215, "Payments"),
  epic(1218, "Search", true),
];

const checkout: PartLine = {
  id: 1042,
  type: "Epic",
  title: "Checkout",
  choice: { join: 1210 },
  suggestion: { kind: "one", id: 1210 },
  options: EPICS,
  canMoveItself: true,
};

const address: PartLine = {
  id: 1062,
  type: "Feature",
  title: "Address book",
  choice: { copy: "Address book" },
  suggestion: { kind: "none" },
  options: [],
  canMoveItself: false,
};

/** Holds the choice, as the dialog does. */
function Demo({ part, ...props }: PartRowProps) {
  const [choice, setChoice] = useState<PartChoice>();
  const now = choice ?? part.choice;
  return (
    <div style={{ width: 592, maxWidth: "100%", minHeight: props.defaultOpen ? 340 : undefined }}>
      <PartRow
        {...props}
        part={{ ...part, ...(now === undefined ? {} : { choice: now }) }}
        chosen={props.chosen || choice !== undefined}
        onChoose={setChoice}
      />
    </div>
  );
}

const meta = {
  title: "Planner/PartRow",
  component: Demo,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: {
    part: checkout,
    original: { teamValue: AREA, related: [1210] },
    type: typeOf("Epic"),
    plural: "Epics",
    targetName: "Release 2",
  },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SuggestedRelated: Story = {};
export const SuggestedTitle: Story = {
  args: {
    original: { teamValue: AREA, related: [] },
    part: { ...checkout, options: [epic(1210, "[Web] Checkout")] },
  },
};
const { choice: _, ...undecided } = checkout;
export const SeveralPossible: Story = {
  args: {
    original: { teamValue: AREA, related: [] },
    part: { ...undecided, suggestion: { kind: "several", ids: [1210, 1212] } },
  },
};
export const ChosenByLead: Story = {
  args: { chosen: true, part: { ...checkout, choice: { join: 1215 } } },
};
export const NewCopy: Story = {
  args: {
    part: address,
    original: { teamValue: AREA, related: [] },
    type: typeOf("Feature"),
    plural: "Features",
  },
};
export const EmptyTitle: Story = {
  args: { ...NewCopy.args, part: { ...address, choice: { copy: "" } } },
};
export const MovesItself: Story = {
  args: {
    original: { teamValue: AREA, related: [] },
    part: { ...checkout, choice: "itself", suggestion: { kind: "none" }, options: [] },
  },
};
export const LongTitles: Story = {
  args: {
    part: {
      ...checkout,
      title: "Checkout for guests and returning customers",
      options: [epic(1210, "Checkout for guests and returning customers in every country")],
    },
  },
};
export const Choosing: Story = { args: { defaultOpen: true } };
export const ChoosingNoneOfType: Story = { args: { ...NewCopy.args, defaultOpen: true } };
