# TimelineHeader

The head of the sprint timeline: the iteration picker on the left, the tools on the right.

## Props

`picker` (the IterationPicker); `density` + `onDensity?`; `onRefresh?`; `loading?`; `zoom?` (slot for the zoom buttons); `onLegend?`, `onCollapseAll?`, `onOptions?` (each shows its icon button only when given).

## Rules

The picker is the title: no separate heading and no repeated dates. Tools, in order: density toggle, zoom (hairline either side), legend, collapse all, refresh, view options; all 24 px icon buttons. Wraps when narrow. While `loading` refresh and collapse all are disabled.

## Behaviour

The tools are a toolbar. Every control is a real button with a label.
