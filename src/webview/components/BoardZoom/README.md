# BoardZoom

The zoom buttons in the header of every board (Sprint timeline, Release planner, Capacity planner).

## Props

`percent` (of the board's default width of a day), `atMin`, `atMax`, `keyName?` (Ctrl, Cmd or Shift, for the tooltips), `loading?` (all three disabled), `onZoomOut?`, `onZoomIn?`, `onReset?`.

## Rules

Three icon buttons (− + reset) and the zoom drawn, in whole %, then a hairline. It stands after the DensityToggle, in the header's right-hand tools. − and + are disabled at the board's limits, reset at 100 %. The % is a polite live region.
