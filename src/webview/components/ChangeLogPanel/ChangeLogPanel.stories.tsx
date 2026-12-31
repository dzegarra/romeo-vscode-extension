import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ChangeGroup, ChangeLine, CopyKept } from "../../plannerProtocol.ts";
import { useRef, useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { ChangeLogPanel, type ChangeLogPanelProps } from "./ChangeLogPanel.tsx";

/** The Changes button and its popover, open: the panel is shown on its real surface, under its trigger. */
function Open({
  width = 600,
  ...props
}: Omit<ChangeLogPanelProps, "open" | "anchor" | "onClose"> & { width?: number }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(true);
  return (
    <div style={{ width, height: 520, display: "flex", justifyContent: "flex-end" }}>
      <div>
        <Button
          ref={trigger}
          variant="secondary"
          compact
          expanded={open}
          onClick={() => setOpen(!open)}
        >
          Changes
        </Button>
      </div>
      <ChangeLogPanel {...props} open={open} anchor={trigger} onClose={() => setOpen(false)} />
    </div>
  );
}

const meta = {
  title: "Planner/ChangeLogPanel",
  component: ChangeLogPanel,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  render: (args) => <Open {...args} />,
  args: { open: true, anchor: { current: null } },
} satisfies Meta<typeof ChangeLogPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

const at = new Date(2026, 11, 4, 10, 52).getTime();
const applied: ChangeGroup = {
  id: "g3",
  at,
  title: "Move #60301 to Sprint 128",
  state: "applied",
  lines: [
    {
      id: 60301,
      field: "Iteration",
      old: "Platform Sprint 127",
      new: "Platform Sprint 128",
      rev: 4,
    },
    { id: 68120, field: "Iteration", old: "Sprint 127", new: "Sprint 128", rev: 2 },
  ],
};
const partly: ChangeGroup = {
  id: "g2",
  at: at - 3_600_000,
  title: "Move 3 work items to Sprint 129",
  state: "partly",
  error: "#68131 was changed by someone else since: it was not written.",
  lines: [{ id: 68130, field: "Iteration", old: "Sprint 128", new: "Sprint 129", rev: 7 }],
};
const undone: ChangeGroup = {
  id: "g1",
  at: at - 86_400_000,
  title: "Assign #60295 to Ana Ruiz",
  state: "undone",
  lines: [{ id: 60295, field: "Assigned To", old: "Unassigned", new: "Ana Ruiz", rev: 3 }],
};

export const Applied: Story = {
  args: { subtitle: "MVP R3 · 1 change", groups: [applied] },
};

export const PartlyApplied: Story = {
  args: { subtitle: "MVP R3 · 2 changes", groups: [applied, partly] },
};

/** Undo found conflicts: one box per line. */
export const PartlyAppliedConflicts: Story = {
  args: {
    subtitle: "MVP R3 · 2 changes",
    groups: [
      applied,
      {
        ...partly,
        error:
          "#68131 was changed by someone else since: it was not written.\n#68132 was changed by someone else since: it was not written.",
      },
    ],
  },
};

export const Undone: Story = {
  args: { subtitle: "MVP R3 · 3 changes", groups: [applied, partly, undone] },
};

/** The plan is locked: Undo is disabled until "Edit plan". */
export const Locked: Story = {
  args: { subtitle: "MVP R3 · 1 change", groups: [applied], locked: true },
};

export const Writing: Story = {
  args: {
    subtitle: "MVP R3 · 1 change",
    groups: [undone],
    busy: true,
    writing: {
      title: "Move 3 work items to Sprint 129",
      done: 1,
      lines: [
        { id: 68130, text: "Iteration Sprint 128 → Sprint 129" },
        { id: 68131, text: "Iteration Sprint 128 → Sprint 129" },
        { id: 68132, text: "Iteration Sprint 128 → Sprint 129" },
      ],
    },
  },
};

/** A sprint creation (040): its lines are sentences, with no id and no old value. */
const sprintLine = (kind: "created" | "added", text: string, team?: string): ChangeLine => ({
  id: 0,
  field: "Sprint",
  old: "",
  new: text,
  rev: 0,
  sprint: {
    kind,
    path: "Release 1\\Sprint 8",
    id: "00000000-0000-0000-0000-000000000008",
    start: 20800,
    end: 20813,
    ...(team === undefined ? {} : { team }),
  },
});
const created: ChangeGroup = {
  id: "s1",
  at,
  title: "Created Sprint 8 for 2 teams",
  state: "applied",
  lines: [
    sprintLine("created", "created Sprint 8 (2026-12-14 → 2026-12-25)"),
    sprintLine("added", "Sprint 8 added to Platform", "platform"),
    sprintLine("added", "Sprint 8 added to Quality", "quality"),
  ],
};

export const SprintsCreated: Story = {
  args: { subtitle: "MVP R3 · 1 change", groups: [created] },
};

/** Undo kept a sprint that is in use. */
export const SprintsPartlyApplied: Story = {
  args: {
    subtitle: "MVP R3 · 1 change",
    groups: [{ ...created, state: "partly", error: "Sprint 8 is used by 3 work items: it stays" }],
  },
};

export const SprintsUndone: Story = {
  args: { subtitle: "MVP R3 · 1 change", groups: [{ ...created, state: "undone" }] },
};

/** A move to another release (041): the copy created first, then each item's iteration, parent and dates. */
const moveLine = (id: number, field: string, old: string, value: string): ChangeLine => ({
  id,
  field,
  old,
  new: value,
  rev: 5,
});
const copy: ChangeLine = {
  id: 70210,
  field: "Created",
  old: "",
  new: "Customer accounts",
  rev: 1,
  created: { type: "Epic", from: 60100 },
};
const moved: ChangeGroup = {
  id: "m1",
  at,
  title: "Moved Sign in with a passkey to Release 9",
  state: "applied",
  lines: [
    copy,
    moveLine(60301, "System.IterationPath", "Shop\\Release 8", "Shop\\Release 9"),
    moveLine(60301, "System.Parent", "60100", "70210"),
    moveLine(60301, "Microsoft.VSTS.Scheduling.StartDate", "2026-12-14", ""),
    moveLine(60301, "Microsoft.VSTS.Scheduling.TargetDate", "2027-01-08", ""),
    moveLine(68120, "System.IterationPath", "Shop\\Release 8\\Sprint 2", "Shop\\Release 9"),
  ],
};

export const MovedToRelease: Story = {
  args: { subtitle: "Release 8 · 1 change", groups: [moved] },
  render: (args) => <Open {...args} width={700} />,
};

/** A write failed part way: what was written stays in the group. */
export const MovedPartlyApplied: Story = {
  args: {
    subtitle: "Release 8 · 1 change",
    groups: [
      {
        ...moved,
        state: "partly",
        lines: moved.lines.slice(0, 3),
        error:
          "Updating #68120 failed: it was changed by someone else meanwhile. 2 of 3 written (see Changes: Undo puts them back).",
      },
    ],
  },
  render: (args) => <Open {...args} width={700} />,
};

/** Undo put everything back and set the copy to Removed. */
export const CopySetToRemoved: Story = {
  args: { subtitle: "Release 8 · 1 change", groups: [{ ...moved, state: "undone" }] },
  render: (args) => <Open {...args} width={700} />,
};

/** After Undo only the copy is left: its line says why it stays, with a link to it. */
const keptCopy = (kept: CopyKept, reason: string): Story => ({
  args: {
    subtitle: "Release 8 · 1 change",
    groups: [
      {
        ...moved,
        state: "partly",
        lines: [{ ...copy, created: { type: "Epic", from: 60100, kept } }],
        error: `#70210 stays: ${reason}`,
      },
    ],
  },
  render: (args) => <Open {...args} width={700} />,
});

export const CopyKeptWithChildren = keptCopy("children", "it has children");
export const CopyKeptChanged = keptCopy("changed", "it was changed since");
export const CopyKeptNoRemovedState = keptCopy("noRemovedState", "its type has no Removed state");

export const Empty: Story = { args: { subtitle: "MVP R3 · 0 changes", groups: [] } };
