# TargetPicker

Where a move or a split goes (041/FR-002): the project's iteration tree, always unfolded, with dates and a search, on baby-ui's `combobox`. Used by `ReleaseMoveDialog` (and the split dialog).

## Props

`targets?` (`TargetRow[]`; left out: "Reading the iterations…"), `value?` (the picked path), `onChange(path)`, `disabled?`, `defaultOpen?`, `defaultQuery?`.

## Behaviour

- Nothing is chosen for the lead. The trigger shows the path without the project and the dates ("No dates").
- The popup is as wide as the trigger. It opens at the chosen row, else at the first iteration that is not past, which can be seen a little below the top. Past ones say "past"; rows that cannot be picked are grey; the chosen one has a tick.
- Search matches the name; matches stay under their grey parents, with "3 of 14". Enter picks the marked row, Escape closes the popup only.
- No row can be picked: "No other iteration" and what to do.
- `ReleaseCombobox` (same folder) is the trigger, popup and rows it shares with `PartRow`.
