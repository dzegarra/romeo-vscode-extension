# Tasks: Snooze team rule alerts

**Input**: `specs/054-snooze-rule-alerts/` (spec.md, plan.md). Tests for the pure module are required (FR-009, SC-004); other tests follow the files each task touches.

## Format

`- [ ] Tnnn [P?] [US?] [UI:variant?] Description with path`. [P]: parallel, different files.

## Phase 1: Foundational (blocks every story)

- [x] T001 Add `src/core/rules/snooze.ts` + `snooze.test.ts`: `Snooze`, `Duration`, `Split`, `snoozeKey`, `splitSnoozed`, `endOf` (working days, local time, `TZ` fixed in the test), `prune`, `untilText`, custom parse `^\d+\s*[hd]$` 1 h–30 d (FR-002, FR-003, FR-007, FR-009; plan Decisions). Cover weekend, custom working days and DST (SC-004).
- [x] T002 [P] Add `subject?` to `Alert` in `src/core/rules/alerts.ts` per plan (tagGroups → group, duplicates → other id, requiredFields → field, task rules → task id, `tasksOpenWhenFinished` none, `pullRequestTask` → PR id); update its tests.
- [x] T003 [P] Add `rule` and `subject?` to `PrWarning` and make `reviewerNote` return `{ rule, subject?, text }[]` in `src/core/rules/prWarnings.ts`; branch policy message gets rule `branchPolicyReviewers`; fix callers and tests.
- [x] T004 Add `src/store/snoozeStore.ts` (+ test): `globalState` key `romeo-azdo.snoozes`, `list`/`add`/`remove`, prune on read and write, `onDidChange`, one `setTimeout` to the soonest end re-armed on change, cleared on dispose (FR-007, FR-008).

**Checkpoint**: pure module and store ready; no behaviour change yet.

## Phase 2: User Story 1 - Snooze a work item alert (P1) 🎯 MVP

**Goal**: snooze one alert or all of an item's; it leaves lines and counts, a chip shows; it returns at its end.
**Independent Test**: spec US1.

- [x] T005 [US1] [UI:variant] Design the "N snoozed" chip on WorkItemCard (both densities) and PullRequestCard on the canvas with `/ui-design` (ui-designer, Opus); dark theme, 300 px, variant of ZzBadge / MetaBadge / Badge chosen in the design; owner approves; record the board and canvas link here. Approved 16 Dec 2026: sections 7–10 of board "Tracks on cards (038) and snoozed chip (054)", page Sprint sidebar, <https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL>.
- [x] T006 [US1] Split alerts in `src/core/sidebar/viewModel.ts` (+ test): inputs `snoozes` and `now`; card gets `snoozed`; toFix, banner, badge, Show only these, `alwaysShowAlerts` and compact count use active alerts only (FR-004); `alertCount.ts` takes active only.
- [x] T007 [US1] Protocol `src/webview/protocol.ts`: card `snoozed?: { message; until }[]`.
- [x] T008 [US1] Menu: flags `canSnooze` / `hasSnoozed` in `src/core/menu/viewFlags.ts`, catalog entry and `package.json` (command, `webview/context` entry in `5_edit` after Fix `@4`, Fill to `@5`; myWork and details) (FR-006, plan Decisions).
- [x] T009 [US1] `src/commands/snooze.ts` `snoozeAlert` for work items: pick one alert or "All N alerts", then duration pick with `untilText` descriptions and Custom… input box validation (FR-003); wire in `src/extension.ts` (SnoozeStore, render on change, pass `snoozes`/`now` to the view model).
- [x] T010 [US1] [UI:variant] Implement the chip on `src/webview/components/WorkItemCard/` (both densities, tooltip) to match T005's board, with stories (one snoozed, several, all snoozed, compact). Reference: T005 board. Self-check: ui-check (depends on T005).

**Checkpoint**: US1 works; run plan Checks 1 and 3.

## Phase 3: User Story 2 - Snooze a pull request warning (P2)

**Goal**: PR warnings and reviewer note lines can be snoozed; the PR stays not ready.
**Independent Test**: spec US2.

- [x] T011 [US2] `src/store/pullRequestStore.ts` (+ test): split warnings and reviewer note lines with the store's snooze list and a clock; `notReady` from the unsplit list; track station (018) and warning list from active ones; cautions never offered (FR-001, FR-004).
- [x] T012 [US2] Extend T008–T009 to PR cards of myWork and review PRs: `canSnooze` from PR facts, label "Snooze a team rule warning…", one pick item per warning or reviewer line (`src/core/menu/`, `src/commands/snooze.ts`, `package.json`); protocol `snoozed?` on the PR card.
- [x] T013 [US2] [UI:variant] Implement the chip on `src/webview/components/PullRequestCard/` (mine, review) to match T005's board, with stories (warning snoozed, reviewer line snoozed, not ready). Reference: T005 board. Self-check: ui-check (depends on T005).

**Checkpoint**: US2 works; run plan Check 4.

## Phase 4: User Story 3 - See and end snoozes (P3)

**Goal**: list, tooltips, unsnooze, "M snoozed".
**Independent Test**: spec US3.

- [x] T014 [US3] [UI:variant] Design the muted snoozed row of BeforeCompletion (300 px and details panel 700 px) and the "· M snoozed" part of the alerts Banner on the canvas with `/ui-design`, one board each; owner approves; record boards and links here. Approved 16 Dec 2026: board "Before completion · snoozed rows (054)" (Details panel page) and board "Work tab alerts banner · M snoozed (054)" (Sprint sidebar page), canvas https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL. Only snoozed rows left: muted rows alone, no count or check; heading count leaves snoozed out; the banner part carries the bell-off glyph (new Banner prop), also on the resolved banner.
- [x] T015 [US3] `src/commands/snooze.ts`: `unsnoozeAlerts` (pick when several) and `showSnoozed` ("Romeo: Show snoozed alerts", soonest first, "No snoozed alerts", pick ends it); `package.json` palette and menu entries; register in `src/extension.ts` (FR-006, FR-007).
- [x] T016 [US3] "M snoozed" in `src/vscode/rulesStatusBar.ts` tooltip, `alertCount.ts` and banner data (`snoozed?: number` in `src/webview/protocol.ts`); no banner, badge or status item with snoozes only (FR-005, US3 scenario 1).
- [x] T017 [US3] [UI:variant] Implement the muted row in `src/webview/components/BeforeCompletion/` ("snoozed until …", after active rows; feed it from the details data) and "· M snoozed" in the alerts Banner, with stories (banner with snoozed items, row at 300 and 700 px). Reference: T014 boards. Self-check: ui-check (depends on T014).

**Checkpoint**: all stories work; plan Checks 2 and 5.

## Phase 5: Polish

- [x] T018 [P] Edit in place `specs/025-team-rules/spec.md` (FR-004, FR-005, US1 note: counts exclude snoozed) and add a "Snooze an alert" section to `docs/guide/team-rules.md`.
- [x] T019 Run plan Checks 1–6 (Check 6: no request in the log), then `npm run check`.

## Implement chats

1. **Chat A — core + US1**: T001–T004, T006–T009 (T005 design first, with the owner's approval), then T010.
2. **Chat B — US2 + US3 host side**: T011, T012, T015, T016 (needs chat A).
3. **Chat C — UI**: T013, T014, T017 (design approvals first), then T018–T019 (needs chats A and B).

## Dependencies

Phase 1 → US1 → US2 → US3 → Polish. Within phases: T002 ∥ T003; T005 can start at once and blocks T010 and T013; T014 blocks T017. MVP: Phase 1 + US1.
