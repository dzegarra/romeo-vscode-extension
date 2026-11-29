# Contract: commands, settings and inputs of the details panel

## Commands

| Command                       | Title                            | Arguments           | Notes                                               |
| ----------------------------- | -------------------------------- | ------------------- | --------------------------------------------------- |
| `romeo-azdo.details.open`     | Azure DevOps: Open work item…    | `id?` (number)      | no id: an input box asks for one (digits only)      |
| `romeo-azdo.details.openCard` | Open (sidebar card context menu) | context of the card | hidden from the palette; same as `open` with the id |
| `romeo-azdo.details.pin`      | Pin                              | —                   | hidden from the palette                             |

## Settings (`romeo-azdo.details.*`)

| Setting                   | Type                                              | Default                | Requirement |
| ------------------------- | ------------------------------------------------- | ---------------------- | ----------- |
| `designLinkHosts`         | string[] (host names)                             | `["figma.com"]`        | FR-003      |
| `beforeCompletion.fields` | string[] (field reference names)                  | `[]`                   | FR-012 (b)  |
| `beforeCompletion.tags`   | string[]                                          | `[]`                   | FR-012 (b)  |
| `confirmStateMove`        | `"never"` \| `"completedOrRemoved"` \| `"always"` | `"completedOrRemoved"` | FR-019      |

A host matches itself and its subdomains (`www.figma.com`). A listed field the item's type does not have is ignored.

## What the panel takes from other specs

| From | What                                                                                  |
| ---- | ------------------------------------------------------------------------------------- |
| 002  | `ProcessModel` of the item's project, `TeamBacklogModel` (task level, roles)          |
| 003  | the user's teams' sprints (sprint name, current, dates)                               |
| 004  | the listed cards; FR-012 changes to "open the panel"                                  |
| 005  | relation parsing, `openPredecessors`                                                  |
| 006  | the gateway, the refresh cycle and visibility rule, the disk cache                    |
| 007  | `BranchFacts`; `romeo-azdo.createBranch`, checkout and delete flows (with an item id) |
| 008  | PR facts; create, publish and open flows (with the item's branch: research R7)        |
| 009  | review facts (votes, who is missing)                                                  |
| 010  | `buildTrack`, `Track`, the sidebar card (Open)                                        |
| 011  | the status bar click opens the panel (FR-008 step-2 switch)                           |
