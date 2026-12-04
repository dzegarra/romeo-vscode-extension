# Tasks: Glossary panel

**Input**: `specs/030-glossary-panel/` (spec.md, plan.md)

**Tests**: pure `core/glossary` modules get `*.test.ts` with recorded answers (plan, Constitution VI); no separate test tasks.

Format: `[ID] [P] [Story] [UI:plain]`. `[UI:plain]` is the owner's waiver (spec, Input): no canvas, existing components and plain tables; ui-check is the light run of plan Decisions. Cite spec and plan, don't restate them.

---

## Phase 1: Setup

- [x] T001 Verify on the four test projects (plan Constitution V): `typeFields` with `$expand=allowedValues` (and `all`) for a system picklist (Severity / Priority), a custom picklist and a non-picklist field; one answer of `boards(team)`, `board(team, id)` (incl. a split column and a 400 case) and `projectTags`. Record API-PROCX-26 in `docs/azure-devops-api.md`; save recorded answers as fixtures next to the existing ones. If there are no values, update FR-008 in spec.md and drop `values` from the plan's Data.

---

## Phase 2: Foundational

**Purpose**: the panel opens, empty, with its wiring, endpoints and shared model.

- [x] T002 [P] Endpoints `boards(team)`, `board(team, id)` in `src/azdo/endpoints/work.ts` and `projectTags` in `src/azdo/endpoints/wit.ts`; `typeFields` gains `allowedValues` if T001 confirms. Tests with T001's fixtures. Depends on T001.
- [x] T003 [P] `src/core/glossary/model.ts` (types and `Section<T>` from plan Data) and `src/webview/glossaryProtocol.ts` (messages from plan Messages) with `*.test.ts` for the protocol guards.
- [x] T004 Panel shell: `src/views/glossaryPanel.ts` + `glossaryPanelHost.ts` (one panel, reveal if open, messages, clipboard `copy` → `copied`, `connection`, project change reloads), `src/store/glossaryStore.ts` (skeleton: sections start `loading`, Refresh, caches with 006's time), `src/commands/glossary.ts` (`romeo-azdo.glossary.open`), `src/extension.ts` wiring (detailsStore's `projectFields`, `typeForm`, `typeFields` readers passed in), `package.json` command + sidebar "…" menu entry, `vite.webview.glossary.mts`, build script and `scripts/check-package.mjs` page list. `src/webview/glossary/` `main.tsx`, `App.tsx` with header (project name, SearchBox, RefreshButton, status line), Fold sections, no project / not signed in states (Sign in, Choose project), `page.css`; stories `Screens.stories.tsx`: loading, no project. [UI:plain] Self-check: ui-check. Depends on T002, T003.

**Checkpoint**: Romeo: Open glossary opens an empty panel; run again reveals it.

---

## Phase 3: User Story 1 - Fields of a type (P1) 🎯 MVP

**Goal**: fields in form order with label, reference name, kind, Required, click to copy.

**Independent Test**: spec US1; plan Check 1, 4.

- [ ] T005 [US1] `src/core/glossary/fields.ts` + test: rows from 012's `parseForm` groups (header, then Details groups), then fields the form does not show by label; kind and picklist flag from the project field list, `required` from the type's fields (FR-005); form unreadable → rows by label without groups (FR-004). Fixtures of the four processes (Agile Bug "Repro Steps" → `Microsoft.VSTS.TCM.ReproSteps`, a `Custom.*` field).
- [ ] T006 [US1] Fields section in `glossaryStore.ts` (project fields 1, chosen type's fields + form 2, `pickType`, session-persistent type and fold state, other types on pick) and the Fields UI in `App.tsx`: type picker (hidden and disabled types last), table, Required mark, focusable names, Enter/click copies, "Copied <name>" status line (FR-009). Stories: loaded, one section in error. [UI:plain] Self-check: ui-check. Depends on T004, T005.

---

## Phase 4: User Story 2 - Types, states and board columns (P1)

**Goal**: types with states in process order; each chosen team's board columns with mapped states.

**Independent Test**: spec US2; plan Check 2.

- [ ] T007 [P] [US2] `src/core/glossary/types.ts` + test: types with name, reference name, colour, icon, level of the first chosen team (002/teamBacklog), hidden/disabled last, states in process order with category (FR-006).
- [ ] T008 [P] [US2] `src/core/glossary/boards.ts` + test: levels in rank order (portfolio highest first, then requirement, then task), hidden levels out, column → state per type, split Doing / Done (FR-007); a board read that fails (400 API-PROCX-15, 500 TF400499 per API-PROCX-26) → team block `error`.
- [ ] T009 [US2] Types and Board columns sections in `glossaryStore.ts` (process model and team data from cache; per chosen team 1 + levels reads, cached; `noTeams` → "Choose teams to see their boards" with `chooseTeams`) and in `App.tsx` (TypeMarker, StateMarker, Badge; "Boards could not be read" line per team). Stories: loaded with two teams, a team in error, no teams. [UI:plain] Self-check: ui-check. Depends on T006, T007, T008.

---

## Phase 5: User Story 3 - Search (P2)

**Goal**: one search box filters every section; Fields search covers all types.

**Independent Test**: spec US3; plan Check 3.

- [ ] T010 [P] [US3] `src/core/glossary/search.ts` + test: normalise (case, accents), filter each section by any name in a row, group field matches by type, per-section "No match".
- [ ] T011 [US3] Search in `App.tsx`: filter in the webview (FR-010); the first search sends `loadAllTypes` and the store loads missing types' fields and forms, at most 4 at a time (plan Performance), shown as a loading line in Fields; clearing restores the view and the chosen type. Stories: search with no match, search matching a column. [UI:plain] Self-check: ui-check. Depends on T009, T010.

---

## Phase 6: User Story 4 - Tags and picklist values (P3)

**Goal**: project tags; picklist rows unfold to allowed values.

**Independent Test**: spec US4.

- [ ] T012 [US4] Tags section (store read of `projectTags`, wrapped list, "No tags in this project") and, if T001 confirmed values, `values` in `fields.ts` plus an unfoldable picklist row (not unfoldable when values are unreadable, FR-004); tags and values join the search. Story: tags and an unfolded picklist. [UI:plain] Self-check: ui-check. Depends on T011.

---

## Phase 7: Documentation and checks

- [ ] T013 [P] Point to the glossary where settings ask for names (FR-014): `docs/guide/settings.md`, `team-rules.md`, `fill-field-values.md`; guide README if it lists commands.
- [ ] T014 Run the Checks of plan.md (1–6) on the test org, including the request count of a cold and a warm open; fix what fails; record the results in the commit message; tick this file. Depends on T012, T013.

---

## Dependencies

- T001 → T002. T002, T003 parallel → T004 → US1 (T005 → T006) → US2 (T007, T008 parallel → T009) → US3 (T010 parallel → T011) → US4 (T012). T013 can start after T004 for its text, final after T012; T014 last.

## Implementation Strategy

MVP is T001–T006 (US1). US2 adds the two pure modules and one store/UI task; US3 and US4 are small increments on the same page.

## Implement chats

- **Chat 1: T001–T004.** API verification, endpoints and the empty panel; one chat so the shell is tested before the sections.
- **Chat 2: T005–T009 (US1, US2).** Both fill the same store and `App.tsx`; T007 and T008 are pure and independent. If heavy, move T007–T009 to chat 3.
- **Chat 3: T010–T014 (US3, US4, docs, checks).** Search, tags and values on the same page, then the guide and the live checks.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
