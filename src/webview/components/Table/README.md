# Table

A plain data table. Built on the baby-ui `table` (`components/ui/table`), pinned to the default variant, compact density, no border.

## Props

`Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`, `TableCaption`. Any table attribute passes through (`className`, `aria-*`). A selected row is `data-state="selected"`. A group cell uses `TableHead scope="rowgroup" rowSpan={n}`.

## Rules

Read-only data; a thing you can click inside a cell is a `Button` or a `Chip`. Set column widths with `className` on the `Table` (fixed layout) and on `TableHead`.
