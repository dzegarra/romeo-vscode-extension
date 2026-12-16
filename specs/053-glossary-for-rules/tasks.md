# Tasks: Glossary for rules

**Input**: [spec.md](spec.md), [plan.md](plan.md)

Format: `[ID] [P] [Story] [UI:plain]`. `[UI:plain]` is the owner's waiver (spec, Input), as in 030: no canvas, existing components and plain tables; ui-check is the light run of plan Decisions (both themes, 700 px). Tests sit next to their module; cite spec and plan, don't restate them.

## Phase 1: Foundational

- [x] T001 Remove boards: delete `src/core/glossary/boards.ts` + test, `boards()`/`board()` in `src/azdo/endpoints/work.ts`, the board readers in `src/extension.ts`, board fixtures under `test/fixtures/*/glossary/board*.json` and their recording in `scripts/record-fixtures.mjs`, `filterBoards` in `src/core/glossary/search.ts`, `BoardBlock`/`BoardColumn` and `boards` in `src/core/glossary/model.ts`, `level` in `GlossaryType` and `types.ts`, `chooseTeams` in `src/webview/glossaryProtocol.ts` and the page (plan Decisions). `npm run test:changed`, lint, type check.
- [x] T002 Model and messages per plan Data and Messages: `GlossaryModel` gets `process?`, `teams: Section<string[]>` (no `noTeams`), no `chosen`; states keep `categoryOverridden`; `pickType` → `loadType { name }` in `glossaryProtocol.ts` (+ test). Depends on T001.

**Checkpoint**: the page builds without boards; existing sections still show.

---

## Phase 2: User Story 1 - Work item types with their states by category (P1) 🎯 MVP

**Goal**: process in the header; one folded block per work item type with its States table.

**Independent Test**: spec US1.

- [x] T003 [P] [US1] `src/core/glossary/process.ts` `processLabel` (plan Data, Decisions "Parent process") + test with `test/fixtures/_org/processes.json` and each test project's `project.json`: system → no parent, Agile Custom → "Agile"; missing name → undefined.
- [x] T004 [P] [US1] `statesByCategory` in `src/core/glossary/types.ts` (FR-004: order Proposed, InProgress, Resolved, Completed, Removed; process order within; empty categories out) + tests on Scrum PBI and a state moved by 039.
- [x] T005 [US1] Reads: `processes(gateway, org)` in `src/azdo/endpoints/process.ts` (API-PROCX-1); `templateName` on `Connection` in `src/store/connectionStore.ts` (API-ORG-2); `glossaryStore.ts` sets `model.process` (process list in its `QueryCache`, keyed per org; failure → name alone, FR-010); `src/extension.ts` passes both. Store tests. Depends on T002, T003.
- [x] T006 [US1] Page in `src/webview/glossary/App.tsx`: header "Process: <name> (inherits <parent>)"; Work item types section with one Fold block per type (TypeMarker, name, reference name, Disabled/Hidden Badge, last), blocks folded by default, fold state in `vscode.setState`; States table "State category" / "State name" with `rowSpan`, "Changed by setting" Badge (plan Decisions); copy `Button variant="icon" icon="copy"` on type name, reference name, category, state (FR-008). Every label says "work item type" (FR-009). Stories in `Screens.stories.tsx`: loaded with a block unfolded, inherited header, loading, no project. [UI:plain] Self-check: ui-check. Depends on T004, T005.

**Checkpoint**: plan Checks 1 and 2.

---

## Phase 3: User Story 2 - Fields of each work item type (P1)

**Goal**: a Fields table in each block, read on unfold.

**Independent Test**: spec US2.

- [x] T007 [US2] `glossaryStore.ts`: `loadType(name)` replaces `pickType` (reads on first unfold, FR-005); no chosen type. Fields table in the block below States: "Label" / "Reference name", copy button on the reference name; loading line; "Fields could not be read." with States still shown. Drop the type picker, kind, Required and values from the page (`GlossaryField` keeps them, plan Decisions). Story: one block's fields in error. Update `App.browser.test.tsx`. [UI:plain] Self-check: ui-check. Depends on T006.

**Checkpoint**: plan Check 3.

---

## Phase 4: User Story 3 - Tags and teams to copy (P2)

**Goal**: Tags and all of the project's Teams, one per line, copyable.

**Independent Test**: spec US3.

- [x] T008 [US3] `glossaryStore.ts` `teams` from `teamStore.allTeams` (via `src/extension.ts`, replacing the followed-teams reader); Tags and Teams sections in `App.tsx` as one-per-line lists with a copy button each, **Copy all** for Teams (one `copy` joined by `\n`); "No tags in this project". Store test: every team listed, set up or not. [UI:plain] Self-check: ui-check. Depends on T002.

**Checkpoint**: plan Check 4.

- [x] T012 [US1] Group the work item type blocks by backlog level (spec FR-003, US1 scenarios 4–6, edge cases; plan Decisions "Backlog levels"): each type's process behavior into `ProcessModel` (`src/core/process/`), `groupByLevel` in `src/core/glossary/levels.ts` + tests on Agile Custom and Scrum fixtures, the default team's backlog in `glossaryStore.ts` (via `src/extension.ts`), level sub-headings in `App.tsx`, Bug's note. Stories updated. [UI:plain] Depends on T007, T008.

---

## Phase 5: User Story 4 - Search across the glossary (P2)

**Goal**: one search over type blocks, Tags and Teams.

**Independent Test**: spec US4.

- [x] T009 [US4] `filterTypeBlocks` in `src/core/glossary/search.ts` (plan Decisions "Search": a name match keeps the block whole, otherwise matching state rows with their category and matching field rows) + tests; `App.tsx`: matching blocks unfold while searching, others hidden, sections say "No match", clearing restores fold state; first search still sends `loadAllTypes`. Story: search with no match. [UI:plain] Self-check: ui-check. Depends on T007, T008.

**Checkpoint**: plan Check 5.

---

## Phase 6: Polish

- [x] T010 [P] Edit 030 in place (plan Project Structure: FR-003, FR-005 to FR-008, FR-011, US1, US2, US4, SC-004, Key Entities, UI pieces) so it describes the panel as now built; `docs/guide/*.md` say "work item type" and no longer mention Board columns; the 053 line in `specs/README.md`. No "replaced by" notes.
- [ ] T011 Run plan Checks 1 to 6 on the test organization; `npm run check`; report spec.md, plan.md, tasks.md sizes against their limits.

---

## Dependencies

- T001 → T002 → T005, T008. T003 → T005. T004, T005 → T006 → T007. T007, T008 → T012 → T009. All → T010, T011.
- US1 and US2 share `App.tsx` and `glossaryStore.ts` (US2 after US1); US3 also edits them; US4 needs every section.

## Implementation Strategy

MVP = Foundational + US1 (process header and states by category). Then US2, US3, US4, Polish.

## Implement chats

1. **All of it**: T001–T011. Every story edits the same three files (`glossaryStore.ts`, `App.tsx`, `Screens.stories.tsx`) and the work is small, so one chat is lighter than handing state between several. If heavy, move T009–T011 (search and polish) to a second chat.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end with the tasks ticked.
