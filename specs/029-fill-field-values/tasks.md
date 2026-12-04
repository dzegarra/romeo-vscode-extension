# Tasks: Fill field values

**Input**: `specs/029-fill-field-values/` (spec.md, plan.md)

**Format**: `[ID] [P?] [Story] Description`. [P] = parallel (different files). No UI task: no new UI (FR-011); the Clear alert reuses 025's alert line (WorkItemCard story, both themes, 300 px; a port of 025's line, no canvas round).

## Phase 1: Setup

- [x] T001 Verify on the test org (FR-010, constitution V) and record API-PKG-1..3, API-BLD-13, API-WI-24 in docs/azure-devops-api.md: package versions of a project feed and an organization feed (`isDeleted`, `publishDate`, latest flag, name query by substring), the answer without Packaging permission, the latest succeeded run of one pipeline on one branch with `buildNumber`, a text field written and removed with `test /rev`. Seed the test org (a project feed, an organization feed, a Universal package with three versions, one deleted). Before any code.

---

## Phase 2: Foundational (pure core, endpoints, setting)

**⚠️ No story starts before this phase.**

- [x] T002 [P] Pure `src/core/fill/`: `settings.ts` (FR-001, bad entry ignored and logged once), `entries.ts` (entry for an item; first wins), `value.ts` (port OLD `lastPublishedVersion` + `integrationBuildValue`, notes per source and failure, FR-004), `reopened.ts` (FR-008), `placeholders.ts` (FR-012, POSIX and Windows quoting), `afterMove.ts`; each with `*.test.ts`, OLD `integrationBuild.test.ts` ported (SC-004). Types per plan Data.
- [x] T003 [P] Endpoints (plan Project Structure, API ids of T001): `src/azdo/endpoints/packages.ts` (new; project path, 404 → organization path, remembered), `builds.ts` (+ `latestSucceededRun`, `definition`), `wit.ts` (+ `updateField` with `test /rev`; replace or remove; 412 and 400 handled per plan Write). Tests with recorded fixtures.
- [x] T004 `package.json`: setting `romeo-azdo.fill.fields` (schema with `oneOf` per source, resource scope, `restrictedConfigurations`), command `romeo-azdo.fillField` (hidden from the palette); the menu entry is generated from the catalog in T007. Descriptions and snippets come in T012. Depends on T002.

**Checkpoint**: `npm run check` passes with the setting off.

---

## Phase 3: User Story 1 - Fill a field from a source (P1) 🎯 MVP

**Goal**: Fill field value… proposes a value from the entry's source and writes what the user confirms.

**Independent Test**: spec US1, scenarios 1–5; plan Checks 2–4.

- [x] T005 [US1] `src/vscode/fillSources.ts`: the four source readers (package, pipeline with branch from 024's base branch, command via `execFile` 10 s, VS Code command; trust check, `romeo-azdo.*` refused; FR-003, FR-012, FR-013); pipeline id and repository and `typeFields` kept as metadata (006). Depends on T002, T003.
- [x] T006 [US1] `src/commands/fill.ts`: Fill (quick pick when several entries, input box of FR-006, revision test write, status bar 5 s, refresh); wire `src/extension.ts`. Depends on T005.
- [x] T007 [P] [US1] 017's menu: `src/core/menu/catalog.ts` entry "Fill field value…" (flag `hasFill`, group 5_edit), `src/core/cards/models.ts` + `workItemCard.ts` `fillFields`, handler `fill` in `src/commands/menu.ts`; tests. Depends on T002.
- [x] T008 [US1] 025's Fix a broken team rule…: fix "fill" next to a `requiredFields` "is empty" alert of the same field (`src/core/rules/alertFixes.ts`, `src/commands/rules.ts`); tests. Depends on T006, T007.

**Checkpoint**: Fill works from the menu and from the fix.

---

## Phase 4: User Story 2 - Fill offered on a state change (P2)

**Goal**: the box opens by itself right after the extension's own move into an entry's state.

**Independent Test**: spec US2.

- [x] T009 [US2] Call `afterMove` after `ok` in both writeState paths (menu Change state and the Details panel) in `src/extension.ts` / `src/commands/fill.ts`, on the item the PATCH returned; no box when the field has a value or the move was made in the browser. Depends on T006.

---

## Phase 5: User Story 3 - Clear a value left on a reopened item (P3)

**Goal**: the reopened alert and its Clear fix, opt-in per entry.

**Independent Test**: spec US3; plan Check 6.

- [x] T010 [US3] [UI:port] Rule `fillReopened` in `src/core/rules/alerts.ts` + `alertInput.ts` (entries' fields read with the sidebar items, FR-009), alert text of US3, same-category state silent; fix "clear" (modal showing the value, `updateField` remove) in `alertFixes.ts`, `src/commands/rules.ts`, `fill.ts`; Clear offered after a move back (afterMove). WorkItemCard story with this alert, both themes, 300 px. Reference: 025's alert line stories. Self-check: ui-check. Depends on T006, T009.

---

## Phase 6: Documentation and polish

- [x] T011 [P] Guide page `docs/guide/fill-field-values.md` (plan Documentation: a complete example per source, placeholders with POSIX and PowerShell script, Clear, trust, permissions, troubleshooting table) and the other pages: `settings.md`, `team-rules.md`, guide `README.md`, `privacy.md`, `troubleshooting.md`.
- [x] T012 `package.json` descriptions (`markdownDescription` with the two-entry example, one-line example and guide link per property) and `defaultSnippets` per source; extend `scripts/check-settings-doc.mjs` to check guide links and heading anchors. Depends on T011.
- [x] T013 Run the Checks of plan.md on the test org (1–6); record the results in the commit message; tick this file. Harness: 1–6 passed (2026-12-04), no fixes; partial: real untrusted window, valid PAT without Packaging, native UI and the 10 s timeout not run live.

---

## Dependencies

- T001 → everything. T002, T003 parallel → T004 → stories. US1 → US2 → US3 (all use `fill.ts`). T011 can start after T004; T012 after T011; T013 last.

## Implementation Strategy

MVP is US1 (T001–T008). US2 is one task on top. US3 and the docs follow.

## Implement chats

- **Chat 1: T001–T004.** Verification and the pure core, endpoints and setting; nothing user-visible, so the next chat starts from tested building blocks.
- **Chat 2: T005–T009 (US1, US2).** Same files (`fill.ts`, `extension.ts`); US2 is one call on US1's work. If heavy, move T008 and T009 to chat 3.
- **Chat 3: T010–T013 (US3, docs, checks).** The alert and its story, the guide page and descriptions, then the live checks. If heavy, move T011–T012 to their own chat.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked.
