# ChangeLogPanel

The side panel of the Changes button of the Release planner (032, port of the old ChangeLogPanel): one group per action, newest first.

## Props

`subtitle` ("MVP R3 · 4 changes"), `groups` (`ChangeGroup[]` of `plannerProtocol`, newest first), `locked`, `busy`, `writing` (`{title, lines, done}`: the group being written), `onUndo(groupId)` (the page sends `undo`), `onClose()`.

## Rules

- 380 px wide at most, a raised panel with a pop shadow; the parent places it.
- A group: time, title, Undo, then `#id field old → new` lines. `partly` adds a "partly applied" tag and the error; `undone` is faded with an "undone" tag and no Undo.
- Undo is disabled while the plan is locked (its label says to click "Edit plan") or a write runs.
- The group being written sits on top: `✓` per written line, `…` per waiting one, "n of m".
- Footer: kept 30 days; Undo skips what someone changed since and never deletes work items.

## Behaviour

A landmark named "Changes written by the planner"; each group is a section named by its title; errors are `role="alert"`.
