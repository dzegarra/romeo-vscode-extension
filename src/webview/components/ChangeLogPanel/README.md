# ChangeLogPanel

The popover under the Changes button of both planners (032, port of the old ChangeLogPanel), on `PopoverPanel`: one group per action, newest first.

## Props

`open`, `anchor` (the Changes button), `subtitle` ("MVP R3 · 4 changes"), `groups` (`ChangeGroup[]` of `plannerProtocol`, newest first), `locked`, `busy`, `writing` (`{title, lines, done}`: the group being written), `onUndo(groupId)` (the page sends `undo`), `onOpen(id)` (the link of a kept copy; the page sends `openItem`), `onClose()` (Close, Escape, a press outside).

## Rules

- `var(--overlay)` wide, kept in the viewport; the surface is the popover's own. Title row in the header, groups in the scrolling body, the 30-day text in the footer.
- The page ignores `onClose` while the move dialog (Undo) is open, so using the dialog does not close the popover.
- A group: time, title, Undo, then `#id field old → new` lines. `partly` adds a "partly applied" tag and the error; `undone` is faded with an "undone" tag and no Undo.
- A copy a release move or split created (041, `line.created`) is "`#id` Created <type>: <title>, split from #from"; the type is the one on the line. Its group is titled "Moved <title> to <target>", and its other lines are iteration, parent and date lines. Once the group is `undone` the line ends "set to Removed". A copy Undo left (`created.kept`) adds "stays: it has children" (or "it was changed since", "its type has no Removed state") and an "Open #id" link; the group's error box does not repeat that sentence.
- A sprint write (040, `line.sprint`) is its text alone ("created Sprint 8 (… → …)", "Sprint 8 added to Quality"): no id, field or arrow. Its group's Undo label says that unused sprints are deleted and used ones stay.
- Undo is disabled while the plan is locked (its label says to click "Edit plan") or a write runs.
- The group being written sits on top: `✓` per written line, `…` per waiting one, "n of m".
- Footer: kept 30 days; Undo skips what someone changed since and never deletes work items; undoing a sprint creation deletes only unused sprints.

## Behaviour

A dialog named "Changes written by the planner"; each group is a section named by its title; errors are `role="alert"`.
