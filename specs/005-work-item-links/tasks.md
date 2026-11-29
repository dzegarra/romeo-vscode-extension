# Tasks: Work item links

**Input**: [spec.md](spec.md), [plan.md](plan.md). Format and rules: see [001 tasks](../001-connection-and-sign-in/tasks.md).

**Depends on**: 001 Phase 1 (fixtures with `$expand=relations` for the seeded items and the `playground` development links), 002 (categories, for open predecessors).

## Phase 2: Foundations

- [x] T001 [P] Domain types `src/core/links/model.ts`: `WorkItemLinks`, `DevelopmentReference` (`branch | commit | pullRequest | build | other`)

## Phase 3: User Story 2, parents and children (P1)

- [x] T002 [P] [US2] Test `src/core/links/parseRelations.test.ts`: parent, children, predecessor, successor, related, duplicate of, duplicates, from the seeded relations of the four projects; target id from the URL end; malformed URL ignored (FR-001, FR-002) [FR-008]
- [x] T003 [US2] Implement `parseRelations.ts`

## Phase 4: User Story 1, open predecessors on the card (P1)

**Independent test**: Agile #12 shows "Waiting for 1: #16".

- [x] T004 [P] [US1] Test `src/core/links/openPredecessors.test.ts`: open unless the category is in the "done for dependencies" set (default Completed, Removed; Resolved too with `romeo-azdo.resolvedCountsAsDone`); unreadable predecessors excluded and counted; closed items have none (FR-004, FR-005)
- [x] T005 [US1] Implement `openPredecessors.ts`; setting `romeo-azdo.dependencies.doneCategories`
- [x] T006 [US1] Resolved counted as done by default? Decided 2026-11-29: setting romeo-azdo.resolvedCountsAsDone, off by default

## Phase 5: User Story 3, related items and duplicates (P2)

- [x] T007 [US3] Duplicates on both sides and related lists in the card model (with 004 T012) (FR-006) [FR-003]

## Phase 6: User Story 4, development links kept for later (P3)

- [x] T008 [P] [US4] Test `src/core/links/devLinks.test.ts`: branch (`%2F`), commit and PR (`%2f`, written by Azure DevOps), names with slashes, unknown artifact kinds kept raw (API-DEV-1) [FR-007, FR-008]
- [x] T009 [US4] Implement `devLinks.ts`; the card shows the count only in phase one

## Dependencies

T001 → all. T003 → T004, T007. T004 needs 002 `stateCategory`.
