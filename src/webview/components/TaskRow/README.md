# TaskRow

A task-level item inside its card: ring, title, assignee. The details panel has its own variant, `DetailsTaskRow`, with `TaskList` and `AddTaskRow` (below).

## Props

`id`, `title`, `type`, `state`, `assignee` ("You", a name, or nothing for unassigned), `depth` (1, or 2 under a task-level item), `level` (default 4), `selected`, `focused`, `hovered`, `onOpen`.

### DetailsTaskRow, TaskList and AddTaskRow (012)

- `DetailsTaskRow`: `id`, `title`, `type`, `assignee`, `states` (`StateOption[]`, the type's states in process order), `writing` (the state being written), `refused` (Azure DevOps' message), `branches` (strings already formatted, "repo: branch"), `pullRequests` (`{id, title?}`), `disabled` (another write is in flight), `onOpen`, `onMove(to)`. Stories only: `menuOpen`, `confirming`, `tipOpen` (`"branches"` or `"pullRequests"`).
- `TaskList`: the bordered list the rows sit in (a `ul`).
- `AddTaskRow`: `taskType`, `adding` (the title being added), `refused` (`{title, message}`), `onAdd(title)`. Stories only: `typing`.

## Rules

28 px, `radius-sm`, hover `raised-hover`. A closed task has a muted title. Every task of the card is listed, whoever has it (004/FR-005). Your own tasks have no avatar (it is your list); other people and "unassigned" do.

Details variant: rows of 32 px in a `TaskList`: type marker, `#id`, title (opens the task), avatar (also "You"), and the state pill (ring, name, chevron) that opens the states menu. The current state has a check at the end and the accent-soft fill; picking it only closes the menu. A state that asks for it (`confirm`) shows "Move #26 to **Done**?" with Move and Cancel under the row; Cancel writes nothing. While writing, the pill shows a spinner and the target name. A refusal is danger text under the row. Add task: "+ Add task" (muted), then the type marker and an input labelled "Title of the new task" with the hint "Enter" (Enter adds a trimmed, non-empty title; Esc cancels), then the muted title with a spinner and "adding…", or with "Try again" and the refusal.

Link icons (013): after the title and before the avatar, a 14 px `git-branch` (muted) when the task has branches and a `git-pr` (link colour) when it has pull requests, branch first. Neither: no icon and no gap. Each is focusable with an `aria-label` ("Branches: payments-web: 25-card-picker", "Pull requests: !59 Call the payments API"); hover or focus opens a `Hint` tooltip with a heading line and one line per item ("!62" alone when a PR has no title). They open nothing.

## Behaviour

`treeitem`. Enter opens it; ← goes back to the card.

Details variant: a plain list item, not a tree item. The pill opens a compact `Menu` (components/Menu: arrows move, Enter or click picks, Esc and a click outside close it and the focus goes back to the pill). The confirmation takes the focus on Move; Esc cancels it.
