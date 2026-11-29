# Implementation Plan: Work item links

**Spec**: [spec.md](spec.md) · **Architecture**: [../../docs/architecture.md](../../docs/architecture.md) · **Status**: Draft

## Technical context

Relations come with the items read by 004 (`$expand: relations`); targets are read in 004's "missing items" batch. No request of its own.

## Constitution check

II: unreadable targets excluded from counts. IV: 0 extra requests (SC-002).

## Modules

| Module                           | Responsibility                                                          | Tests                                                         |
| -------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| `core/links/parseRelations.ts`   | `WorkItemLinks` from `relations[]` (FR-001, FR-002)                     | the seeded links of the four projects; unknown types kept raw |
| `core/links/devLinks.ts`         | `DevelopmentReference` from `vstfs:///Git/...`, `%2F`/`%2f` (API-DEV-1) | branch, commit, PR, Build, unknown                            |
| `core/links/openPredecessors.ts` | open predecessors with the "done for dependencies" categories (FR-004)  | Resolved is done only with `romeo-azdo.resolvedCountsAsDone`  |

## Settings

`romeo-azdo.dependencies.doneCategories` (default `["Completed","Removed"]`; with `romeo-azdo.resolvedCountsAsDone` a Resolved item is classified as Completed).

## Order of work

1. Parsers + tests on recorded relations. 2. Wire into the 004 builder (waiting line, duplicate marks, dev link count).
