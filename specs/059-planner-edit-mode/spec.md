# Feature Specification: Planner edit mode

**Feature Branch**: `059-planner-edit-mode`

**Created**: 2026-12-29

**Status**: Draft

**Input**: "Improve the way users can make the timeline boards editable (Release planner and Capacity planner). The button is easy to miss, people forget that the board is in edit mode, and they change things involuntarily." (owner, 2026-12-29). Design approved the same day: canvas board [Planners · Edit mode](https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#artboard-planner-edit-mode), round 3.

Builds on 032/FR-011 (lock), 032/FR-013 (writes), 032/FR-014 (Changes and Undo), 033/FR-004 (Sync dates), 045 and 051 (Members capacity edits). "Editing" means the plan is unlocked; "locked" is the default.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Always see that the board is in edit mode (Priority: P1)

The lead clicks "Edit plan" in either planner. An amber frame appears around the panel, the button becomes a solid amber "Done", and the footer says that changes are saved to Azure DevOps and when the plan locks. The timeline does not move. "Done" takes all of it away.

**Why this priority**: the forgotten edit mode is what causes the unwanted writes.

**Independent Test**: in each planner, note where the first lane is, click "Edit plan", then "Done": the frame, the button and the footer change and the lane stays where it was.

**Acceptance Scenarios**:

1. **Given** a locked planner, **When** the lead clicks "Edit plan", **Then** the frame, "Done" and the footer line show, and no part of the board changes position or size.
2. **Given** the lead is editing and does nothing, **When** a minute passes, **Then** the footer shows one minute less.
3. **Given** dates that do not match (033/FR-004), **When** the lead starts editing the Release planner, **Then** "3 dates to sync" shows in the header, its popover lists them, and "Sync dates" asks for confirmation as today.

---

### User Story 2 - The plan does not stay open by accident (Priority: P2)

The lead leaves the planner for another tab, or stops working on it. When they come back, the plan is locked.

**Why this priority**: it removes the case where the signs of story 1 are not being looked at.

**Independent Test**: start editing, open another tab over the planner, come back: it is locked. Start editing, wait 5 minutes: it is locked.

**Acceptance Scenarios**:

1. **Given** the lead is editing, **When** another tab covers the planner, **Then** it is locked when they return.
2. **Given** a Members capacity edit that still waits (051/FR-010), **When** the planner is covered, **Then** the edit is written and the plan locks.
3. **Given** `lockAfterMinutes` is not set, **When** 5 minutes pass without a use, **Then** the plan locks.

---

### User Story 3 - Find "Edit plan" when it is needed (Priority: P3)

The lead drags a card on a locked plan. The card stays, and a hint at the pointer says "The plan is locked", with an "Edit plan" button.

**Why this priority**: today nothing happens and nothing says why.

**Independent Test**: on a locked planner, drag a card: the hint shows; its button starts edit mode; the same drag then works.

**Acceptance Scenarios**:

1. **Given** a locked plan, **When** the lead drags a card, **Then** the hint shows and nothing is written.
2. **Given** the hint is open, **When** the lead presses Escape, clicks elsewhere or waits 4 seconds, **Then** it closes.
3. **Given** a locked plan, **When** the lead clicks a card without dragging, **Then** the click does what it does today and no hint shows.

---

### User Story 4 - See and undo a move that did not ask (Priority: P3)

The lead drops a card whose move has no side effects, so it is written without a dialog (032/FR-013). A message says "Moved #123 to Sprint 7", with "Undo".

**Why this priority**: it is the one card move that writes without asking, so an involuntary one can go unnoticed.

**Independent Test**: while editing, move a card that has not started and has no Tasks: the message shows; "Undo" puts the card back.

**Acceptance Scenarios**:

1. **Given** such a move was written, **When** the lead clicks "Undo" in the message, **Then** the card goes back, as with Undo in Changes.
2. **Given** a move that was confirmed in the dialog, **Then** no message shows.

### Edge Cases

- A write is running when the plan locks (Done, hidden or idle): it finishes, and Changes lists it.
- The move dialog is open when the plan locks: it closes and nothing is written.
- The planner is hidden and shown again at once: it is locked all the same.
- The window loses focus but the planner is still visible: it does not lock; the idle time still counts.
- The plan locks while a card is being dragged: the drop writes nothing and the hint shows.
- The host refuses a write because the plan is locked: nothing is written and the page shows the locked state (as today).
- No dates to sync, or no date fields set: no button.
- The write fails or is refused: the error shows as today, and no "Moved" message.
- A second move is written while a message shows: the new message replaces it.
- Both planners are open: each has its own lock, frame and footer (as today).

## Requirements _(mandatory)_

### Functional Requirements

**Edit mode (US1)**

- **FR-001**: **No movement**: starting or ending edit mode MUST NOT change the position or size of the header, the axis, the lanes or the footer, in either planner, at any width from 700 px.
- **FR-002**: **Frame**: while editing, an amber frame lies over the edges of the whole panel, footer included: 4 px at the top, 2 px at the sides and bottom. It takes no space, lets every click through and covers no text or control. The header keeps its normal background and colours.
- **FR-017**: **Transition**: on a change of mode, the frame's top edge draws from the lock button's side across the panel while its sides and bottom fade in; the button's look and the footer line crossfade. It plays once, in under half a second, and leaving is a quicker fade. Nothing moves (FR-001) or waits for it: controls work from the first frame. With reduced motion, the change is instant.
- **FR-003**: **Button**: "Edit plan" (lock icon, its current look) and "Done" (check icon, solid amber) share one place of fixed width. Release planner: the last control of the header's second row. Capacity planner: where it is today. The solid amber look is a new Button variant, used only for the way out of a mode. A change of mode is announced to screen readers, and the focus stays on the button.
- **FR-004**: **Footer**: while editing, the footer of both planners says "Editing: changes are saved to Azure DevOps · Locks in N min", in the normal text colour with an amber icon. The progress of a load or a write takes its place while it runs. Warnings, errors and unsaved edits at the right of the Capacity footer stay (035/FR-017).
- **FR-005**: **Countdown**: N is the real time left, in whole minutes rounded up. It goes down as time passes and goes back to the full time with each use of the lock.
- **FR-006**: **Header rows**: the Release planner's header is two rows at 700 px. First: title, release, "Up to date" and the view tools. Second: "Capacity planner" and "Changes" at the left; the dates button and "Edit plan"/"Done" at the right. The number of rows depends only on the panel's width, never on which buttons show. A panel wide enough for every button has one row, in the same order, so "Edit plan"/"Done" is always last. A long release name is shortened with an ellipsis. The Capacity planner's header keeps its order.
- **FR-007**: **Dates to sync**: a header button "N dates to sync" replaces the Sync dates bar, under the same conditions (033/FR-004). Its popover has the count by type, the list with old and new dates, and "Sync dates", which asks for confirmation as today. While the sync writes, the popover shows "Writing N of M…" with Cancel, and after a cancel "Cancelled after N of M."; the button stays until the write ends.

**Locking (US2)**

- **FR-008**: **Hidden**: a planner locks when it is no longer visible (another tab covers it, or it closes). An edit that was waiting when it was hidden (051/FR-010) is still written; no other write is accepted from then on.
- **FR-009**: **Idle time**: the default of `lockAfterMinutes` is 5 (was 10). A value the user set is kept, with the same limits (1 to 240). A use is anything that writes or leads to a write: a drop, an answer to a dialog, an edit, a sync, an undo.
- **FR-010**: **Open dialog**: locking closes a move or sync dialog that waits for an answer, and writes nothing. The next move after unlocking works.

**Locked hint (US3)**

- **FR-011**: While locked, dragging a card that could be dragged while editing (items, Features, and cards in the Capacity planner) leaves it in place and opens a hint at the pointer: "The plan is locked" and "Edit plan". It opens once the pointer has moved as far as a drag needs, stays inside the panel, and closes on Escape, a press elsewhere, 4 seconds (not while the pointer or the focus is in it) or a change of the lock. "Edit plan" unlocks; the drag is not carried out. The hint is announced to screen readers and does not take the focus.
- **FR-012**: Members capacity bars keep their own locked behaviour (051/FR-013).

**Message after a move (US4)**

- **FR-013**: After a card move written without a dialog, the planner it was made in shows "Moved #id to <sprint>" with "Undo", above the footer, for 8 seconds or while the pointer or the focus is on it. "Undo" is that of Changes (032/FR-014) for that group. The message goes when the plan locks, when it is replaced, or when Undo is used. Edits of an estimate or of capacity show none.

**All**

- **FR-014**: The host still enforces the lock on every write (032/FR-011).
- **FR-015**: **Requests** (constitution IV): none are added. Undo costs what it does in Changes.
- **FR-016**: Every new state has a story in dark and light, for: the Button variant, the lock button, both headers, both footers, the dates popover (list, writing, cancelled), the locked hint, the message, and both planner screens locked and editing.

## Success Criteria _(mandatory)_

- **SC-001**: In both planners, at 700 px and at 1400 px, the first lane has the same position locked and editing, with and without changes and dates to sync (difference: 0 px).
- **SC-002**: The planner never comes back unlocked after being hidden, in 10 of 10 tries, and no waiting capacity edit is lost.
- **SC-003**: The minutes shown are never more than one minute off the real time left.
- **SC-004**: Every card drag on a locked plan gives the hint and writes nothing.
- **SC-005**: Every card move written without a dialog can be undone from its message with one click.

## Assumptions

- The two planners keep separate locks. Unlocking one does not unlock the other.
- A detail tab opened from a card covers the planner when both are in the same editor group, so it locks the plan (FR-008). Beside the planner, it does not.
- Rejected: asking before every edit, and a draft saved at the end (it reverses 051/FR-009).
- When built, the same commits rewrite in place 032/FR-001 and FR-011 (default, hidden), 033/FR-004 and FR-014 (the bar), and the user guide, the setting's description and the design-system page.
