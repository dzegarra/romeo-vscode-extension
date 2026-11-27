---
description: "Tasks of 014: Sprint timeline (first slice)"
---

# Tasks: Sprint timeline (first slice)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: unit tests for every `src/core/timeline/` module (constitution VI), written before the code and failing first; a grep test for process names (SC-004). Webview components get stories for every state of the plan's UI table; the page gets one `*.browser.test.tsx`.

**Organization**: by user story, in priority order. US1 is the MVP. Designs are **approved** (canvas page "Sprint timeline", 2026-11-28), so no design task: every UI task reads its board with the Artifact tool (`read`) and docs/design-system.md, uses tokens only, names its reference, and ends with "Self-check: ui-check". Old code to port: `vscode-azdo-workitems/src/views/timeline/webview/components/` and its pure modules; replace every state, type or field name with categories, process colours and icon ids (constitution I).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:new] / [UI:variant]**: the path from the plan's UI table
- Paths from the repository root; tests sit next to their module; commit at the end of each phase on `main`.

---

## Phase 1: Setup

- [ ] T001 Verify the pull request commits endpoint against the test org (`playground`) and record it as API-PR-16 in the API notes (look where API-PR-15 lives); then add `pullRequestCommits` in `src/azdo/endpoints/pullRequests.ts` with a test on a fixture (FR-006, constitution V).
- [ ] T002 [P] Add the `ado.timeline.*` settings of plan Messages (`completionColour`, `zoom`, `density`, `groupCompleted`, `eventsAlwaysVisible`, `showWeekends`, `dimCompleted`, `zoomModifier`, `asleepAfterDays` = 0) and command `ado.timeline.open` to `package.json`; feature name `sprintTimeline` for the request log.
- [ ] T003 [P] [UI:variant] Add token `--warning-fg` (dark = `--warning`, light `#8a6200`) in `design/tokens.ts` and docs/design-system.md; add icons zoom-in, zoom-out, zoom-reset, info, collapse-all, sliders in `src/webview/components/icons.tsx` (+ stories). Reference: board "Sprint timeline". Self-check: ui-check.

---

## Phase 2: Foundational (blocks every story)

- [ ] T004 [P] Test first, then port `timelineAxis` to `src/core/timeline/axis.ts`: days, weekends on/off, gap days (no chosen iteration covers), iteration brackets with lanes and `current`, +2 days after only while a chosen iteration is current, up to 1 day before for an earlier PR, `now` (FR-003, TIMELINE-2, TIMELINE-31); working days = union of the chosen teams' (API-TEAM-4). Types `Axis`, `AxisDay` per plan Data.
- [ ] T005 [P] Test first, then port `timelineZoom` to `src/core/timeline/zoom.ts`: "fit" to 1000 %, steps, wheel modifier (TIMELINE-48, TIMELINE-49).
- [ ] T006 [P] Test first, then `src/core/timeline/states.ts`: item updates (API-WI-6, API-WI-19) → `Span[]` by state category: Proposed hatched, InProgress/Resolved in the process colour, Completed/Removed as a round badge with nothing after it, unknown state neutral with its name, moments on a day off move to the next working day unless weekends are shown (FR-004, TIMELINE-35). Approximate span from the state change date when no history (US1-4).
- [ ] T007 [P] Test first, then port `timelineLayout` and placement to `src/core/timeline/layout.ts` (span and mark positions on the axis, stacking, label hugging).
- [ ] T008 [P] Test first (no process-specific state, type or field name in `src/core/timeline/`, SC-004): `src/core/timeline/noProcessNames.test.ts` greps the folder for the four processes' state names and `PBI`/`BUG`/`Task`.
- [ ] T009 `src/webview/timelineProtocol.ts`: types `Axis`, `Span`, `Mark`, `TimelineRow`, `TimelineModel` (plan Data), page and host messages (plan Messages), `parseTimelineMessage` with limits (ids ≤ 64 chars, option names from a closed list, arrays ≤ 200); test each limit and an unknown type → `undefined`.
- [ ] T010 `src/store/timelineStore.ts` (+ test): chosen iterations in `workspaceState` (default: current sprint of each followed team, from 003); history reads per item keyed `id:rev` on disk via `workItemUpdates` (012); at most 6 reads in flight; nothing while the panel is hidden; refresh; log under `sprintTimeline` (constitution IV).
- [ ] T011 `src/views/timelinePanel.ts` and `src/commands/timeline.ts` (+ tests): the single reused `WebviewPanel`, `ado.timeline.open`, a title button in the sidebar view (`package.json` menus), message routing, retained state; wire in `src/extension.ts`.
- [ ] T012 [P] [UI:port] `RefBadge` (FR-012): port old `webview-shared/components/RefBadge` to `src/webview/components/RefBadge/` (tsx, CSS module, README, stories): sm 16 / md 20; type icon by process icon id (unknown = dot) + id without `#`; colour by state category (Removed struck), PR by its state (draft, active, needs you, merged, abandoned); native tooltip type, id, title, state and why a PR needs the user. A pure `prNeedsYou` rule (waits for the user's review, or theirs with failed CI, conflicts or changes requested) in `src/core/timeline/needsYou.ts` with a test. Reference: board "RefBadge". Self-check: ui-check.
- [ ] T013 [UI:variant] Use `RefBadge` in `WorkItemCard`, `TaskRow`, `DetailsHeader`, `DependencyList`, `Breadcrumb`, `BranchList`, `PullRequestCard` under `src/webview/components/` (sidebar cards keep their state ring and name); update their stories and tests. Reference: the same board and the current stories. Self-check: ui-check. Depends on T012.

**Checkpoint**: commit "014 foundation".

---

## Phase 3: User Story 1 - My work items on the axis (P1) 🎯 MVP

**Goal**: FR-001 to FR-004, FR-010. **Independent test**: plan check 1 and 3.

- [ ] T014 [P] [US1] Test first, then `src/core/timeline/sections.ts` (IN PROGRESS and DONE only for now; WAITING FOR REVIEW comes in US3) and `src/core/timeline/viewModel.ts`: rows in 004's order, current sprints from 004's list (0 new requests), other chosen iterations via `src/core/myWork/query.ts` with those paths and one batch read; next step = `buildTrack` caption from `src/core/sidebar/track.ts`, hidden for a bare station name and for Completed/Removed, tone by the `lookAt` station (yourMove, notReached, inFlight); "here" mark for a linked branch checked out in this window; team name for the tooltip with two teams; `state`: loading, empty, noDates, ready (FR-002, spec edge cases).
- [ ] T015 [US1] Wire `timelineStore` and `viewModel` into `timelinePanel.ts`: send `model` on `ready`, on iteration change, on `refresh` and when a history arrives (`patch`); handle `chooseIterations`, `openItem` (opens 012's Details), `refresh`, `fold`; footer text of what loads (FR-010). Depends on T010, T011, T014.
- [ ] T016 [P] [US1] [UI:new] `IterationPicker` in `src/webview/components/TimelineHeader/` or its own folder per the board: by team with dates, several ticked, "no dates", Reset to current sprints. Reference: board "IterationPicker". Stories: by team, no dates, several ticked. Self-check: ui-check.
- [ ] T017 [P] [US1] [UI:port] `TimelineHeader` (old `TimelineHeader.tsx`; `Button`, `DensityToggle`) in `src/webview/components/TimelineHeader/`: title, picker slot, Refresh, density, no repeated dates. Stories: loading. Self-check: ui-check.
- [ ] T018 [P] [US1] [UI:port] `TimelineAxis` + `NowLine` + brackets (old `Axis.tsx`; brackets new) in `src/webview/components/TimelineAxis/`: weekends on/off, gap days hatched without text, stacked brackets hugging their label, current in 2 px `--link`, days left for a current one. Stories: each state of the plan's table. Self-check: ui-check.
- [ ] T019 [P] [US1] [UI:port] `TimelineRow` (old `WorkItemRow`, `Label`, `Bar`, `Mark`; `StateMarker`, `RefBadge`) in `src/webview/components/TimelineRow/`: normal (two lines), compact (one line, state-coloured badge), approximate, loading, dimmed, flashed, next step by station colour (`--warning-fg`, `--link`, `--fg-muted`), completion badge, Proposed hatched. Stories for each. Self-check: ui-check.
- [ ] T020 [P] [US1] [UI:port] `TimelineSection` (old `Sections.tsx`) in `src/webview/components/TimelineSection/`: open, folded with summary ("4 items · 2 need you"; "3 Done · 1 Removed" by state), empty; label colours blue (IN PROGRESS) and green (DONE). Stories. Self-check: ui-check.
- [ ] T021 [US1] [UI:port] `TimelineFooter` in `src/webview/components/TimelineFooter/` (loading text; asleep list slot for US5) and the page `src/webview/timeline/` (`index.tsx`, `App.tsx`, `page.css`) with the screens first load (skeletons), empty, no dates, normal, compact in `Screens.stories.tsx`; `App.browser.test.tsx` (rows appear, RefBadge click sends `openItem`, picker sends `chooseIterations`). Depends on T016–T020. Reference: board "Screens/Timeline". Self-check: ui-check.
- [ ] T022 [US1] Add the webview entry to the build config (as the details page does) and check plan checks 1 and 3 by hand on the four test projects (`playground`, then the Agile, Scrum, CMMI and Basic projects).

**Checkpoint**: commit "014 US1".

---

## Phase 4: User Story 2 - Pull requests and tasks (P2)

**Goal**: FR-005 to FR-008. **Independent test**: plan check 2.

- [ ] T023 [P] [US2] Test first, then port `prLifecycle`, `phaseLayout` and `pullRequestPhases` to `src/core/timeline/phases.ts`: Implementation → Draft → Review → Ready to merge → merged or what the merge still needs; dates from threads (API-PR-4), iterations (API-PR-5), builds (API-BLD-2); unknown drawn approximate; abandoned not drawn; marks (push, ci, reviewer, vote, comment, autoComplete, conflict, finish) with rest/hover split (FR-005, TIMELINE-17, 27, 33, 52).
- [ ] T024 [P] [US2] Test first, then port `codingStart` to `src/core/timeline/codingStart.ts`: earliest of the first commit and the task's activation (TIMELINE-20, TIMELINE-39); "task to do" hatched from creation, "task in progress" from activation (TIMELINE-15).
- [ ] T025 [US2] Extend `viewModel.ts` and `states.ts`: item children (PRs, then tasks without PR, TIMELINE-18), a task with a PR shown through the PR row, task without PR as in progress (with `createPr`), to do or done (faded); "In review" dashed span for an item InProgress after a PR publication, by category (generalized TIMELINE-36); auto-expand rows that need the user (FR-012); tests. Depends on T023, T024.
- [ ] T026 [US2] `timelineStore.ts` (+ tests): per PR threads, iterations and builds once, keyed by last commit + votes + draft; a closed PR once per session; `hoverPr` reads commits and the task's updates once (FR-006, SC-003); expansion persisted per id (FR-008). Wire `expand`, `hoverPr`, `openPr`, `createPr` (008's flow), in `timelinePanel.ts`. Depends on T001, T025.
- [ ] T027 [P] [US2] [UI:port] `TimelineChildRows` (old `ChildRows`, `Action`, `PRSideInfo`; `Tooltip` instead of `Popover`, `Avatar` for reviewers) in `src/webview/components/TimelineChildRows/`: PR and task rows, events at rest (✕ failed CI, ⚠ conflicts) and on hover or focus, reading, failed ("History could not be read"), merged faded, linked task; Create pull request action. Stories for each. Self-check: ui-check.
- [ ] T028 [US2] [UI:port] Expand and collapse in `TimelineRow` and the page (click, keyboard, Collapse all in the header), persisted; stories and browser test (expand sends `expand`, hover sends `hoverPr` once). Self-check: ui-check. Depends on T026, T027.

**Checkpoint**: commit "014 US2".

---

## Phase 5: User Story 3 - Waiting for my review (P3)

**Goal**: TIMELINE-11, TIMELINE-55. **Independent test**: plan check 4.

- [ ] T029 [US3] Test first, then add WAITING FOR REVIEW to `sections.ts` and `viewModel.ts`: each PR waiting for the user's review (009) as a row from its publication to now with Checkout; folded summary "2 waiting" or "none waiting".
- [ ] T030 [US3] Route `checkout {key}` to 009's review checkout in `timelinePanel.ts` (no new write, FR-007); test the routing.
- [ ] T031 [US3] [UI:port] Review rows and the Checkout button in `TimelineChildRows`/`TimelineSection`; stories (open, folded, none waiting); browser test (Checkout sends `checkout`). Self-check: ui-check.

**Checkpoint**: commit "014 US3".

---

## Phase 6: User Story 4 - Reading comfortably (P4)

**Goal**: FR-008. **Independent test**: plan check 5.

- [ ] T032 [US4] Apply options in `viewModel.ts` (group completed, PR events always visible with commits read for visible rows, show weekends, dim completed) and persist `zoom`, `density` and options through `setOption` into the `ado.timeline.*` settings; tests (an option toggle redraws with no request).
- [ ] T033 [P] [US4] [UI:port] `OptionsPanel` (switches) and `TimelineLegend` in `src/webview/components/TimelineOptions/` and `TimelineLegend/`; zoom controls (− + reset, wheel with the modifier) in `TimelineHeader`, zoom at limits; sticky label column with sideways scroll. Stories for each. Self-check: ui-check.
- [ ] T034 [US4] Browser test of the page: zoom applies at once and is sent; an option toggle redraws with no request; section folds are remembered (`fold`).

**Checkpoint**: commit "014 US4".

---

## Phase 7: User Story 5 - Forgotten work, opt-in (P5)

**Goal**: FR-009. **Independent test**: plan check 6.

- [ ] T035 [US5] Test first, then `src/core/timeline/asleep.ts`: with `asleepAfterDays` > 0, an InProgress item whose fields and tasks (`System.ChangedDate` of the item or a task) were not updated for that many working days gets `asleep` on the spans without update; off at 0 (TIMELINE-8, TIMELINE-51).
- [ ] T036 [US5] [UI:port] zZ mark in `TimelineRow` and the asleep list in `TimelineFooter`; a click flashes its row (scroll into view, reduced motion respected). Stories: on, off. Self-check: ui-check.

**Checkpoint**: commit "014 US5".

---

## Phase 8: Polish

- [ ] T037 Check all states in dark and light and with reduced motion (FR-011); run plan checks 1 to 7 on the test org and note the request counts against SC-002 and SC-003.
- [ ] T038 Docs: `src/core/timeline/README.md` and the READMEs of the new components, `docs/design-system.md` (amber text token, RefBadge), the feature list in the main README; run lint, type check and the whole test suite.

---

## Dependencies

Phase 1 → 2 → US1 (MVP) → US2 → US3 → US4 → US5 → Polish. US3, US4 and US5 depend only on US1 and may be done in any order; US2 and US3 share `TimelineChildRows`. T013 depends on T012; T015 on T010, T011, T014; T021 on T016–T020; T026 on T001, T025.
