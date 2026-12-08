# Tasks: State category overrides

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: unit tests next to each module (plan, Project Structure). No UI, so no design or `[UI:…]` tasks.

## Phase 1: Foundational

- [x] T001 Move the shared walk of `stateColors.ts` into `src/core/process/stateOverrides.ts`: `parseStateMap(raw, validate)` (the `{ project: { type: { state: value } } }` walk, lower-cased names, invalid entries skipped) and `lookupState(map, org, project, type, state)` (precedence of FR-002). Make `stateColors.ts` use it. `stateColors.test.ts` passes unchanged; add `stateOverrides.test.ts` for the walk and the precedence.

**Checkpoint**: colors behave as before.

---

## Phase 2: User Story 1 - A state counts as another category everywhere (P1) 🎯 MVP

**Goal**: every view sees the overridden category and its color (FR-001 to FR-005, FR-007).

**Independent Test**: with Bug / Ready-to-test → Completed, a model read through `ProcessStore` classifies that state as Completed with Done's color; an empty setting gives the same model object.

- [x] T002 [US1] Add `src/core/process/stateCategories.ts` (`parseStateCategories`, `applyStateCategories`, plan Data) and `stateCategories.test.ts`. Canonical category spelling, case-insensitive; invalid category ignored; color of the first state of the type in the new category, other than itself (FR-005); sets `categoryOverridden: true`, not `overridden`; never mutates; same model when nothing applies. Test on the four fixture processes and the edge cases of the spec. Add the field to `StateInfo` in `src/core/process/model.ts`. Depends on T001.
- [x] T003 [US1] In `src/store/processStore.ts` apply the categories, then the colors (plan Decisions), on every model given out and in `recolor`; a fourth constructor argument reads the raw `states.categories` setting. `buildTeamBacklog` keeps the pristine model. Extend `processStore.test.ts`: override applied, removed entry brings the original back, `states.colors` wins over the category color, cache holds the pristine model. Depends on T002.
- [x] T004 [US1] In `src/vscode/settings.ts` add `stateCategories()` and `affectsStateCategories(e)`; in `package.json` add the setting (schema with the five-category `enum`, `markdownDescription` with the Ready-to-test example, "this extension only"), next to `states.colors`. Pass the reader to `new ProcessStore(...)` in `src/extension.ts`. Depends on T003.

**Checkpoint**: after a reload, the owner's Bug / Ready-to-test override takes effect everywhere.

---

## Phase 3: User Story 2 - The setting changes take effect without a reload (P2)

**Goal**: FR-006, SC-003.

**Independent Test**: with the sidebar open, add then remove the override; the bug leaves and returns to Working on, with no process metadata read.

- [x] T005 [US2] In the configuration handler of `src/extension.ts`, on `affectsStateCategories(e)`: run the colors branch (`myWork.recolor()`, `detailsStore.recolor()`), then the `affectsDone` branch (`reloadList()`, `detailsPanels.update()`, timeline update when open), and `plannerStore.refresh()` when the planner is visible. Check that the glossary and the rules store read the model on use, not held. Depends on T004.

**Checkpoint**: both stories work.

---

## Phase 4: Polish

- [x] T006 [P] Document the setting in `docs/guide/settings.md` (table row, Ready-to-test example, "this extension only", per-window list of line 7) (FR-008).
- [x] T007 Run `npm run check` and the Checks of plan.md; keep `test/noProcessNames.test.ts` green. Say in the closing message whether spec, plan or tasks exceed their limits.

---

## Dependencies & Execution Order

- T001 → T002 → T003 → T004 → T005, in a line (each builds on the last one's files). T006 can run any time after T004's setting name is fixed.

## Implementation Strategy

MVP is T001 to T004: the override works after a reload. T005 adds the live update.

## Implement chats

1. **All of it** (T001–T007): a single chat. About 8 files, all small and in one data path (`core/process`, `processStore`, settings, extension wiring). One Sonnet sub-agent for T001–T004 (the core and store work, one flow), then T005 and T006 by the main chat or a second sub-agent. Commit at the end with the tasks ticked.
