# TaskRow

A task-level item inside its card: ring, title, assignee.

## Props

`id`, `title`, `type`, `state`, `assignee` ("You", a name, or nothing for unassigned), `depth` (1, or 2 under a task-level item), `level` (default 4), `selected`, `focused`, `hovered`, `onOpen`.

## Rules

28 px, `radius-sm`, hover `raised-hover`. A closed task has a muted title. Every task of the card is listed, whoever has it (004/FR-005). Your own tasks have no avatar (it is your list); other people and "unassigned" do.

## Behaviour

`treeitem`. Enter opens it; ← goes back to the card.
