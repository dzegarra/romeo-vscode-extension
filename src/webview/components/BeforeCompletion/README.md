# BeforeCompletion

What stands in the way of completing a work item, in the details panel's side column (012). Redrawn from the approved "Details panel" board.

## Props

`items`: `BeforeCompletionItem[]` (predecessor with `id`, `title`, `assignee?`; `requiredField`, `listedField`, `listedTag` with `name`). A predecessor may also carry `state?: StateInfo`: with it the row starts with the state ring (`StateMarker` `ringOnly`), without it there is no ring. `onOpen(id)`: a click on a predecessor.

## States

- **Nothing in the way**: no items; a green check and "Nothing in the way".
- **Predecessor**: link "#28 Title", "open predecessor, User 2" and an avatar; without an assignee, "open predecessor" and no avatar.
- **Required field**: "Acceptance Criteria is empty", "required to complete".
- **Listed field / tag**: "Due Date is empty" / "Tag reviewed is missing", "on your list". Both come after the open predecessors (the page orders them).
- **Snoozed alert** (054): `snoozedAlert` with `message` and `until` ("until 15:30"): a muted row after every other one, the bell-off glyph in the ring's slot and "snoozed until 15:30" as its meta line. The heading count leaves it out; with only snoozed rows there is no count and no "Nothing in the way".
