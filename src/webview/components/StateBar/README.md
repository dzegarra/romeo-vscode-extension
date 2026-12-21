# StateBar

The states of a work item's type in one wrapping row; the current one is raised. A click on another moves the item there.

## Props

`states: { name, category, color?, current, confirm, tooltip }[]`, `onMove(state)`, `id` (for the confirmation text), `writing`, `refused`, `conflict`, `onReload`, `hovered` (draws a state as hovered with its tooltip open) and `confirming` (draws the confirmation of a move to that state): the last two are for stories and the canvas.

## Rules

Names and colours come from the process, never from the code. The row wraps (`flex-wrap`); each segment is `flex: 1 1 auto` and never narrower than its text. The current segment has an `accent-line` border and the `raised` surface. A state with no colour or an unknown category is drawn as an unknown state (dotted ring); an item in a Removed state shows it as current like any other.

## Behaviour

Each segment is a button with a `Hint` (baby-ui `tooltip`) (what a click does) on hover after 250 ms and on focus. The current segment does nothing on click.

## Move flow

A state with `confirm: true` opens, under the row, "Move #24 to Done?" with Move and Cancel; focus goes to Move, Escape or Cancel closes it and writes nothing, and focus returns to the segment. A state with `confirm: false` calls `onMove` at once. While `writing` is set, that segment is raised with a spinner and `aria-busy`, the current one stays readable and the others are dimmed and disabled. `refused` shows Azure DevOps' message in a strip with a dismiss button (a new message shows again); `conflict` shows "changed in Azure DevOps since you opened it. Nothing was moved." with Reload, in place of the refusal. The three strips are baby-ui `alert` (`warning` for the conflict, `destructive` for the refusal, `info` on the `raised` fill for the confirmation), with the roles `alert` / `alertdialog`. The spinner is the shared `Spinner`.
