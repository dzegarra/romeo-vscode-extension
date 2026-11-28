# TimelineFooter

The strip under the sprint timeline: what loads now, and the items asleep (US5).

## Props

`footer` (`Footer` of `core/timeline/types.ts`: `loading` text, `asleep` list); `onJump?(id)` (an asleep item was chosen: the page flashes its row).

## Rules

36 px high, a hairline above. Loading text with a small spinner on the left; empty text draws nothing. The asleep list sits on the right under an amber "Asleep" key, each item a link-style button. With neither, the footer is not drawn.

## Behaviour

The loading text is a status region (polite). The asleep items are real buttons.
