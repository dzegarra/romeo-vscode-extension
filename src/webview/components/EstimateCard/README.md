# EstimateCard

The small editor of a card's estimate (035/US6): one number for the team's estimate field. Ported from the old project's EstimateCard, reduced to one field (no days and story points pair: capacity has one unit). It names no work item type.

## Props

`value?` (the estimate now; none: empty), `label?` (the field's name), `draft?` (starts the input instead of `value`), `writing?` (locks the input), `onWrite(value | undefined)`, `onCancel`.

## Rules

Enter writes a valid number (0 or more; a comma counts as a point); an empty input writes `undefined`, which removes the estimate. A value that is not a number turns the input red and Enter does nothing. Esc calls `onCancel`. No card chrome: the caller places it inline on the card. Tokens only: both themes with no extra rule. baby-ui's Input and Number Input are Tailwind components and no webview component uses Tailwind, so it is a plain input styled like `SearchField`.
