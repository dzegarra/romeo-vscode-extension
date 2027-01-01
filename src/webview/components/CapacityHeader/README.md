# CapacityHeader

The header of the Capacity planner (035): the By team | By person | Members capacity switch (`Segments`, 24 px like the tools beside it, an icon each), then at the right, as one group that goes to a second line when it does not fit, Changes, the lock, Compact rows, the zoom, the legend (Members capacity), Refresh and the Capacity settings button. No title and no mode label; warnings and notes are in the footer (`CapacityFooter`, 035/FR-017).

## Props

`grouping`, `off?` (capacity is Off: the header offers "Choose how this project counts capacity…" instead of the settings button), `summary?` and `onGuide?` (the quiet "How capacity is counted" line, By team and By person), `onGrouping`, `onSettings`, `settingsOpen?`, `lock?`, `onLock?`; `density?`, `onDensity?` (`DensityToggle`, "Compact rows"), `zoom?` (a `BoardZoom`, in all three views), `search?` (a `FilterBar`, 042/FR-017: 4 px right of the view switch, on its row, up to 480 px; not drawn in Members capacity), `changes?` (groups in the change log), `logOpen?`, `onLog?`; Refresh: `loading?`, `onRefresh?`.

## Rules

- Changes is the Release planner's tool button (same look and count); it shows in all three views once the release has a group, and opens `ChangeLogPanel` as a popover under it (`logRef` is its anchor; the button is `expanded` while open).
- There is no Apply, Save or Discard: capacity edits are written as they are made (051/FR-010).
- Refresh is `RefreshButton`: it turns while `loading`. "Up to date" is in the footer (`CapacityFooter`).
- The lock (`EditLockButton`) shows in every view; its size and place are the same locked and editing (059 FR-001, FR-003).

`legendRef?` and `settingsRef?` are the buttons the legend and the settings panels hang from (`settingsRef` goes to the link while Capacity is Off, to the sliders button otherwise).
