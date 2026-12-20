import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { SCRUM_24 } from "../../../../design/data.ts";
import type { StateOption } from "../../detailsProtocol.ts";
import { AddTaskRow } from "./AddTaskRow.tsx";
import { DetailsTaskRow, TaskList } from "./DetailsTaskRow.tsx";
import { TaskRow } from "./TaskRow.tsx";

const [done, inProgress, toDo] = SCRUM_24.tasks!;

const sunken = (Story: () => React.ReactNode) => (
  <ul
    style={{
      listStyle: "none",
      margin: 0,
      padding: 4,
      background: "var(--sunken)",
    }}
  >
    <Story />
  </ul>
);

const meta = {
  title: "Rows/TaskRow",
  component: TaskRow,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof TaskRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Done: Story = { decorators: [sunken], args: done! };
export const InProgressFocused: Story = {
  decorators: [sunken],
  args: { ...inProgress!, focused: true },
};
export const ToDoUnassigned: Story = { decorators: [sunken], args: toDo! };

// 021 US3: the branch icon before the avatar; none without a linked branch.
const none = { ...inProgress! };
export const BranchNone: Story = { decorators: [sunken, width(300)], args: none };
/** A linked branch, not checked out: the plain branch icon, the name as tooltip. */
export const BranchLinked: Story = {
  decorators: [sunken, width(300)],
  args: { ...none, branch: { names: ["feature/53-points-table"], here: false, worktree: false } },
};
/** Checked out here: the icon pulses (not under reduced motion). */
export const BranchHere: Story = {
  decorators: [sunken, width(300)],
  args: { ...none, branch: { names: ["feature/53-points-table"], here: true, worktree: false } },
};
/** Checked out in another worktree: the worktree icon. */
export const BranchWorktree: Story = {
  decorators: [sunken, width(300)],
  args: {
    ...none,
    branch: { names: ["feature/53-points-table", "fix/53-totals"], here: false, worktree: true },
  },
};

// The details panel's variant (012 story 5).
const TASK = inProgress!.type;
const states = (current: string): StateOption[] =>
  (
    [
      ["To Do", "Proposed", "#b2b2b2", false],
      ["In Progress", "InProgress", "#007acc", false],
      ["Done", "Completed", "#339933", true],
    ] as const
  ).map(([name, category, color, confirm]) => ({
    name,
    category,
    color,
    current: name === current,
    confirm,
    tooltip: name === current ? `#26 is in ${name}` : `Move #26 from ${current} to ${name}`,
  }));

const row = {
  id: 26,
  title: "Call the payments API",
  type: TASK,
  assignee: "You",
  states: states("In Progress"),
};
const frame = [width(520)];
const room = (Story: () => React.ReactNode) => (
  <div style={{ paddingBottom: 130 }}>
    <Story />
  </div>
);
const alone = (Story: () => React.ReactNode) => (
  <TaskList>
    <Story />
  </TaskList>
);

const detailsMeta = {
  boardsUI: { layout: "column", gap: 12, padding: 8, width: 520 },
};
const detailsArgs = { onOpen: fn(), onMove: fn() };

export const DetailsRest: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} />,
};
export const DetailsLongTitleWithLinks: Story = {
  decorators: [alone, width(500)],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <DetailsTaskRow
      {...row}
      {...detailsArgs}
      title="Call the payments API and retry the charge when the card issuer answers with a soft decline"
      branches={["payments-web: 26-call-payments-api"]}
      pullRequests={[{ id: 59, title: "Call the payments API" }, { id: 62 }]}
    />
  ),
};
export const DetailsMenuOpen: Story = {
  decorators: [alone, room, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} menuOpen />,
};
export const DetailsConfirming: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} confirming="Done" />,
};
export const DetailsWriting: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} writing="Done" />,
};
export const DetailsRefused: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <DetailsTaskRow
      {...row}
      id={27}
      title="Write the end-to-end test"
      assignee={undefined}
      states={states("To Do")}
      refused="You don’t have permission to change this item."
      {...detailsArgs}
    />
  ),
};
export const DetailsList: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <>
      <DetailsTaskRow
        {...row}
        id={25}
        title="Design the card picker"
        states={states("Done")}
        {...detailsArgs}
      />
      <DetailsTaskRow {...row} {...detailsArgs} />
      <DetailsTaskRow
        {...row}
        id={27}
        title="Write the end-to-end test"
        assignee="User 2"
        states={states("To Do")}
        {...detailsArgs}
      />
      <AddTaskRow taskType={TASK} onAdd={fn()} />
    </>
  ),
};
// 013 story 5: the branch and pull request icons after the title.
const linked = [alone, room, ...frame];
export const DetailsBranch: Story = {
  decorators: linked,
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <DetailsTaskRow
      {...row}
      {...detailsArgs}
      branches={["payments-web: 25-card-picker"]}
      tipOpen="branches"
    />
  ),
};
export const DetailsPullRequest: Story = {
  decorators: linked,
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <DetailsTaskRow
      {...row}
      {...detailsArgs}
      pullRequests={[{ id: 59, title: "Call the payments API" }]}
      tipOpen="pullRequests"
    />
  ),
};
export const DetailsBranchAndPullRequest: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <DetailsTaskRow
      {...row}
      {...detailsArgs}
      branches={["payments-web: 25-card-picker"]}
      pullRequests={[{ id: 59, title: "Call the payments API" }]}
    />
  ),
};
export const DetailsNoLinks: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} branches={[]} pullRequests={[]} />,
};
export const DetailsSeveralLinks: Story = {
  decorators: [alone, room, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <DetailsTaskRow
      {...row}
      {...detailsArgs}
      branches={[
        "payments-web: 25-card-picker",
        "payments-api: 25-card-picker",
        "docs: card-picker",
      ]}
      pullRequests={[
        { id: 59, title: "Call the payments API" },
        { id: 62 },
        { id: 64, title: "Retry on timeout" },
      ]}
      tipOpen="pullRequests"
    />
  ),
};
export const DetailsDisabled: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} disabled />,
};
export const OnlyAddTask: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <AddTaskRow taskType={TASK} onAdd={fn()} />,
};
export const DetailsNarrow: Story = {
  decorators: [alone, width(300)],
  parameters: {
    boardsUI: { layout: "column", gap: 12, padding: 8, width: 300 },
  },
  args: done!,
  render: () => (
    <>
      <DetailsTaskRow
        {...row}
        title="Call the payments API and handle every error the service can return"
        {...detailsArgs}
        confirming="Done"
      />
      <DetailsTaskRow
        {...row}
        id={27}
        title="Write the end-to-end test"
        states={states("To Do")}
        refused="You don’t have permission to change this item."
        {...detailsArgs}
      />
      <AddTaskRow
        taskType={TASK}
        onAdd={fn()}
        refused={{
          title: "Handle an expired default card",
          message: "TF401320: Rule Error for field Remaining Work.",
        }}
      />
    </>
  ),
};
export const AddRest: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <AddTaskRow taskType={TASK} onAdd={fn()} />,
};
export const AddTyping: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <AddTaskRow taskType={TASK} onAdd={fn()} typing="Handle an expired default card" />,
};
export const Adding: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <AddTaskRow taskType={TASK} adding="Handle an expired default card" />,
};
export const AddRefused: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <AddTaskRow
      taskType={TASK}
      onAdd={fn()}
      refused={{
        title: "Handle an expired default card",
        message: "TF401320: Rule Error for field Remaining Work.",
      }}
    />
  ),
};

// Interactions (they run as tests).
const pickDone = async (canvasElement: HTMLElement) => {
  const c = within(canvasElement);
  await userEvent.click(c.getByRole("button", { name: /choose a state/ }));
  const items = await screen.findAllByRole("menuitem");
  await expect(items.map((i) => i.textContent?.trim())).toEqual(["To Do", "In Progress", "Done"]);
  await userEvent.click(items[2]!);
  await expect(c.getByRole("alertdialog")).toHaveTextContent("Move #26 to Done?");
  return c;
};
const onMove = fn();
export const ConfirmThenMove: Story = {
  decorators: [alone, room, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} onMove={onMove} />,
  play: async ({ canvasElement }) => {
    onMove.mockClear();
    const c = await pickDone(canvasElement);
    await expect(onMove).not.toHaveBeenCalled();
    await userEvent.click(c.getByRole("button", { name: "Move" }));
    await expect(onMove).toHaveBeenCalledWith("Done");
  },
};
const onMoveCancel = fn();
export const CancelDoesNotMove: Story = {
  decorators: [alone, room, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} onMove={onMoveCancel} />,
  play: async ({ canvasElement }) => {
    onMoveCancel.mockClear();
    const c = await pickDone(canvasElement);
    await userEvent.click(c.getByRole("button", { name: "Cancel" }));
    await expect(c.queryByRole("alertdialog")).toBeNull();
    await expect(onMoveCancel).not.toHaveBeenCalled();
  },
};
const onMoveNow = fn();
export const MoveWithoutConfirmation: Story = {
  decorators: [alone, room, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} onMove={onMoveNow} />,
  play: async ({ canvasElement }) => {
    onMoveNow.mockClear();
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("button", { name: /choose a state/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /To Do/ }));
    await expect(onMoveNow).toHaveBeenCalledWith("To Do");
  },
};
export const MenuClosesOnEscape: Story = {
  decorators: [alone, room, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <DetailsTaskRow {...row} {...detailsArgs} />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("button", { name: /choose a state/ }));
    await expect(await screen.findByRole("menu")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  },
};
const onAdd = fn();
export const EnterAdds: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <AddTaskRow taskType={TASK} onAdd={onAdd} />,
  play: async ({ canvasElement }) => {
    onAdd.mockClear();
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("button", { name: "Add task" }));
    await userEvent.keyboard("{Enter}");
    await expect(onAdd).not.toHaveBeenCalled();
    await userEvent.type(c.getByLabelText("Title of the new task"), "  Handle an expired card ");
    await userEvent.keyboard("{Enter}");
    await expect(onAdd).toHaveBeenCalledWith("Handle an expired card");
  },
};
export const EscCancelsAdding: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => <AddTaskRow taskType={TASK} onAdd={fn()} />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("button", { name: "Add task" }));
    await userEvent.type(c.getByLabelText("Title of the new task"), "Nope");
    await userEvent.keyboard("{Escape}");
    await expect(c.getByRole("button", { name: "Add task" })).toBeVisible();
  },
};
const onRetry = fn();
export const TryAgainAddsAgain: Story = {
  decorators: [alone, ...frame],
  parameters: detailsMeta,
  args: done!,
  render: () => (
    <AddTaskRow taskType={TASK} onAdd={onRetry} refused={{ title: "Same title", message: "No." }} />
  ),
  play: async ({ canvasElement }) => {
    onRetry.mockClear();
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Try again" }));
    await expect(onRetry).toHaveBeenCalledWith("Same title");
  },
};
