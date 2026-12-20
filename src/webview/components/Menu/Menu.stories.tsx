import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Menu, MenuCheckItem, MenuItem, MenuLabel, MenuSeparator } from "./Menu.tsx";

const meta = {
  title: "Primitives/Menu",
  component: Menu,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 260, height: 220 },
  },
} satisfies Meta<typeof Menu>;
export default meta;
type Story = StoryObj<typeof meta>;

const rows = (
  <>
    <MenuLabel>Branch</MenuLabel>
    <MenuItem icon="git-branch">Open worktree</MenuItem>
    <MenuItem icon="refresh">Reload</MenuItem>
    <MenuItem end={<Glyph name="external" />}>See in Azure DevOps</MenuItem>
    <MenuItem icon="check" state>
      Checked out: feature/1234
    </MenuItem>
    <MenuItem icon="x" disabled>
      Disabled
    </MenuItem>
    <MenuSeparator />
    <MenuItem icon="trash" destructive>
      Delete branch
    </MenuItem>
  </>
);

export const Default: Story = {
  args: {
    defaultOpen: true,
    trigger: <Button variant="secondary" label="Branch actions" icon="more" />,
    children: rows,
  },
};
export const Compact: Story = {
  args: {
    defaultOpen: true,
    compact: true,
    trigger: <Button variant="icon" compact icon="more" label="More actions" />,
    children: rows,
  },
};
export const Choices: Story = {
  args: {
    defaultOpen: true,
    trigger: <Button variant="secondary">Release 2</Button>,
    children: (
      <>
        <MenuCheckItem checked={false}>Release 1</MenuCheckItem>
        <MenuCheckItem checked>Release 2</MenuCheckItem>
        <MenuSeparator />
        <MenuCheckItem checked={false}>Date range…</MenuCheckItem>
      </>
    ),
  },
};
