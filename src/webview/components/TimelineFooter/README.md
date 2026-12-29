# TimelineFooter

The strip under the sprint timeline, always drawn: what loads now, and the items asleep (US5).

## Props

`footer?` (`Footer` of `core/timeline/types.ts`: `loading` text, `asleep` list; left out before the first model); `asleepAfterDays?` (the setting; 0 is off); `asleepShown?` (default true; false: neither "Nothing asleep" nor "Asleep check off" is said, as in the Release planner, which does not check them); `onJump?(id)` (an asleep item was chosen: the page flashes its row); `busy?` (default true: the ring turns beside the loading line; false: plain text), `onRetry?()` (Whole team: Retry of a failed team load), `line?` and `editing?` (059/FR-004, FR-017: the planner's `EditingLine`, passed while locked too; while `editing` it is crossfaded in over the loading text, in the same grid cell, so the footer keeps its size; a load or write in progress (`busy` with a text, or the team's load) takes its place; the hidden one is inert). While `editing` the whole strip is tinted `--warning-soft` (progress included), at the same size; it fades in and out, instantly with reduced motion.

## Rules

36 px high, a hairline above, never removed, so the timeline does not jump when a load ends. Left: the loading text with a small spinner. Right (group, `margin-left: auto`):

- items asleep: an amber "Asleep" key and one small `RefBadge` per item (ids only), each a button. The long text ("User Story 24 · title · in progress, no update for N working days") is the button's `title` and `aria-label`. The list wraps, no "+N".
- none asleep: muted "Nothing asleep".
- `asleepAfterDays` 0: muted "Asleep check off", title "Asleep after days is 0 in the settings".
- Loading and asleep show together.

## Behaviour

The loading text is a status region (polite). The asleep items are real buttons; hover underlines the id; focus shows the ring.

## Whole team (015 FR-012)

The team data's line is said here and nowhere else (`footer.team`):

- loading: the same spinner and text as above ("Loading the team's work: the work items of 3 people", or "members of <team>, then their work items" while the members are read), after the 014 loading text;
- failed: a danger glyph, "The team's work could not be read: <error>" (an alert; the text is cut with an ellipsis, the full text is its title) and a mini Retry button;
- nobody chosen: the muted hint "Only your work is shown. Choose teammates or a whole team with People to see their work under yours.";
- asleep items name their owner after the badge: "(you)", then the first name. The button's long text ends with the owner's full name.
