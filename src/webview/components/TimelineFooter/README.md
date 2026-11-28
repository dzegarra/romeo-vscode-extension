# TimelineFooter

The strip under the sprint timeline, always drawn: what loads now, and the items asleep (US5).

## Props

`footer?` (`Footer` of `core/timeline/types.ts`: `loading` text, `asleep` list; left out before the first model); `asleepAfterDays?` (the setting; 0 is off); `onJump?(id)` (an asleep item was chosen: the page flashes its row).

## Rules

36 px high, a hairline above, never removed, so the timeline does not jump when a load ends. Left: the loading text with a small spinner. Right (group, `margin-left: auto`):

- items asleep: an amber "Asleep" key and one small `RefBadge` per item (ids only), each a button. The long text ("User Story 24 · title · in progress, no update for N working days") is the button's `title` and `aria-label`. The list wraps, no "+N".
- none asleep: muted "Nothing asleep".
- `asleepAfterDays` 0: muted "Asleep check off", title "Asleep after days is 0 in the settings".
- Loading and asleep show together.

## Behaviour

The loading text is a status region (polite). The asleep items are real buttons; hover underlines the id; focus shows the ring.
