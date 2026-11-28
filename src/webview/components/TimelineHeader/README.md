# TimelineHeader

The head of the sprint timeline: the iteration picker on the left, the tools on the right.

## Props

`picker` (the IterationPicker); `density` + `onDensity?`; `onRefresh?`; `loading?`; `refreshing?` (a load is running; defaults to `loading`); `zoom?` (slot for the zoom buttons: `TimelineZoom`); `legendOpen?`, `optionsOpen?` (their buttons are drawn pressed, `aria-expanded`); `onLegend?`, `onCollapseAll?`, `onOptions?` (each shows its icon button only when given).

## Rules

The picker is the title: no separate heading and no repeated dates. Tools, in order: density toggle, zoom (hairline either side), legend, collapse all, refresh, view options; all 24 px icon buttons. Wraps when narrow. While `refreshing` (defaults to `loading`) collapse all is disabled and Refresh is busy: see RefreshButton.

## Behaviour

The tools are a toolbar. Every control is a real button with a label.

## TimelineZoom

`zoom` (percent), `fit` (the zoom at which the axis fits the lanes), `keyName?` (Ctrl, Cmd or Shift, for the tooltips), `onZoomOut`, `onZoomIn`, `onReset`. A group of three icon buttons (− + reset) and the zoom drawn, in %. − is disabled at "fit", + at 1000 %, reset at 100 %. The % is a polite live region.
