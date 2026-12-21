# TimelineHeader

The head of the sprint timeline: the iteration picker on the left, the tools on the right.

## Props

`picker` (the IterationPicker); `scope?` (the ScopeToggle, first in the right-hand group); `people?` (the PeoplePicker, in Whole team only); `density` + `onDensity?`; `onRefresh?`; `loading?`; `refreshing?` (a load is running; defaults to `loading`); `zoom?` (slot for the zoom buttons: `TimelineZoom`); `legendOpen?`, `optionsOpen?` (their buttons are drawn pressed, `aria-expanded`); `onLegend?`, `onOptions?` (each shows its icon button only when given); `legendRef?`, `optionsRef?` (the buttons the panels hang from).

## Rules

The picker is the title: no separate heading and no repeated dates. The People button follows it on the left (015); the scope toggle is the first control of the right-hand group (022 FR-008); nothing else is added at runtime (015 FR-012). Tools, in order: scope toggle, density toggle, zoom (hairline either side), legend, refresh, view options; all 24 px icon buttons. Wraps when narrow. While `refreshing` (defaults to `loading`) Refresh is busy: see RefreshButton. Fold, unfold and Today live in TimelineCorner.

## Behaviour

The tools are a toolbar. Every control is a real button with a label.

## TimelineZoom

`zoom` (percent), `fit` (the zoom at which the axis fits the lanes), `keyName?` (Ctrl, Cmd or Shift, for the tooltips), `onZoomOut`, `onZoomIn`, `onReset`. A group of three icon buttons (− + reset) and the zoom drawn, in %. − is disabled at "fit", + at 1000 %, reset at 100 %. The % is a polite live region.
