import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./Table.tsx";

const meta = {
  title: "Primitives/Table",
  component: Table,
  parameters: { docs: { description: { component: componentDocs(readme) } } },
} satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Label</TableHead>
          <TableHead scope="col">Reference name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Title</TableCell>
          <TableCell>System.Title</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>State</TableCell>
          <TableCell>System.State</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};

export const GroupCell: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Category</TableHead>
          <TableHead scope="col">State</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableHead scope="rowgroup" rowSpan={2} className="align-top font-normal">
            InProgress
          </TableHead>
          <TableCell>Active</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Resolved</TableCell>
        </TableRow>
        <TableRow>
          <TableHead scope="rowgroup">Completed</TableHead>
          <TableCell>Closed</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};

export const SelectedRow: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Label</TableHead>
          <TableHead scope="col">Reference name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Title</TableCell>
          <TableCell>System.Title</TableCell>
        </TableRow>
        <TableRow data-state="selected">
          <TableCell>State</TableCell>
          <TableCell>System.State</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};
