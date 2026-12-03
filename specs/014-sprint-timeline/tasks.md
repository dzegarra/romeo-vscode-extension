---
description: "Tasks of 014: Sprint timeline (first slice)"
---

# Tasks: Sprint timeline (first slice)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: every `src/core/timeline/` module has a test written first (constitution VI); components have stories for each state of the plan's UI table; the page has a `*.browser.test.tsx`.

**Organization**: by user story; US1 is the MVP. Designs are **approved** (canvas page "Sprint timeline", 2026-11-28), so no design task: each UI task reads its board (Artifact `read`) and docs/design-system.md, uses tokens only, and ends with "Self-check: ui-check". Old code: `vscode-azdo-workitems/src/views/timeline/webview/components/` and its pure modules; no state, type or field name of one process (constitution I).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:new] / [UI:variant]**: the path from the plan's UI table
- Paths from the repository root; tests sit next to their module; commit at the end of each phase on `main`.

---

## Phase 1: Setup

- [x] T001 Verify the pull request commits endpoint against the test org (`playground`) and record it as API-PR-16 in the API notes; then add `pullRequestCommits` in `src/azdo/endpoints/pullRequests.ts` with a test on a fixture (FR-006, constitution V).
- [x] T002 [P] Add the `romeo-azdo.timeline.*` settings of plan Messages (`completionColour`, `zoom`, `density`, `groupCompleted`, `eventsAlwaysVisible`, `showWeekends`, `dimCompleted`, `zoomModifier`, `asleepAfterDays` = 0) and command `romeo-azdo.timeline.open` to `package.json`; feature name `sprintTimeline` for the request log.
- [x] T003 [P] [UI:variant] Add token `--warning-fg` (dark = `--warning`, light `#8a6200`) in `design/tokens.ts` and docs/design-system.md; add icons zoom-in, zoom-out, zoom-reset, info, collapse-all, sliders in `src/webview/components/icons.tsx` (+ stories). Reference: board "Sprint timeline". Self-check: ui-check.

---

## Phase 2: Foundational (blocks every story)

- [x] T004 [P] Test first, then port `timelineAxis` to `src/core/timeline/axis.ts`: days, weekends, gap days, brackets with lanes, +2 days after only while an iteration is current, 1 day before for an earlier PR, `now` (FR-003, TIMELINE-2, 31); working days = union of the teams' (API-TEAM-4).
- [x] T005 [P] Test first, then port `timelineZoom` to `src/core/timeline/zoom.ts`: "fit" to 1000 %, steps, wheel modifier (TIMELINE-48, TIMELINE-49).
- [x] T006 [P] Test first, then `src/core/timeline/states.ts`: item updates (API-WI-6, API-WI-19) → `Span[]` by state category: Proposed hatched, InProgress/Resolved in the process colour, Completed/Removed as a round badge with nothing after it, unknown state neutral with its name, moments on a day off move to the next working day unless weekends are shown (FR-004, TIMELINE-35). Approximate span from the state change date when no history (US1-4).
- [x] T007 [P] Test first, then port `timelineLayout` and placement to `src/core/timeline/layout.ts`.
- [x] T008 [P] `src/core/timeline/noProcessNames.test.ts`: greps the folder for the four processes' state names and `PBI`/`BUG`/`Task` (SC-004).
- [x] T009 `src/webview/timelineProtocol.ts`: types `Axis`, `Span`, `Mark`, `TimelineRow`, `TimelineModel` (plan Data), page and host messages (plan Messages), `parseTimelineMessage` with limits (ids ≤ 64 chars, closed option names, arrays ≤ 200); tested.
- [x] T010 `src/store/timelineStore.ts` (+ test): chosen iterations in `workspaceState` (default: current sprint of each followed team, from 003); history reads per item keyed `id:rev` on disk via `workItemUpdates` (012); at most 6 reads in flight; nothing while the panel is hidden; refresh; log `sprintTimeline`.
- [x] T011 `src/views/timelinePanel.ts` and `src/commands/timeline.ts` (+ tests): the single reused `WebviewPanel`, `romeo-azdo.timeline.open`, a title button in the sidebar view (`package.json` menus), message routing, retained state; wire in `src/extension.ts`.
- [x] T012 [P] [UI:port] `RefBadge` (FR-012): port old `webview-shared/components/RefBadge` to `src/webview/components/RefBadge/` per FR-012 and the plan's UI table states. A pure `prNeedsYou` rule (waits for the user's review, or theirs with failed CI, conflicts or changes requested) in `src/core/timeline/needsYou.ts` with a test. Self-check: ui-check.
- [x] T013 [UI:variant] Use `RefBadge` in `WorkItemCard`, `TaskRow`, `DetailsHeader`, `DependencyList`, `Breadcrumb`, `BranchList`, `PullRequestCard` under `src/webview/components/` (sidebar cards keep their state ring and name); update their stories and tests. Self-check: ui-check. Depends on T012.

**Checkpoint**: commit "014 foundation".

---

## Phase 3: User Story 1 - My work items on the axis (P1) 🎯 MVP

**Goal**: FR-001 to FR-004, FR-010. **Independent test**: plan check 1 and 3.

- [x] T014 [P] [US1] Test first, then `src/core/timeline/sections.ts` (IN PROGRESS and DONE only for now; WAITING FOR REVIEW comes in US3) and `src/core/timeline/viewModel.ts`: rows in 004's order (current sprints from its list, others via `src/core/myWork/query.ts` + one batch read); next step = `buildTrack` caption from `src/core/sidebar/track.ts`, hidden for a bare station name and for Completed/Removed, tone by the `lookAt` station (yourMove, notReached, inFlight); "here" mark for a linked branch checked out in this window; team name for the tooltip with two teams; `state`: loading, empty, noDates, ready (FR-002, spec edge cases).
- [x] T015 [US1] Wire `timelineStore` and `viewModel` into `timelinePanel.ts`: send `model` on `ready`, on iteration change, on `refresh` and when a history arrives (`patch`); handle `chooseIterations`, `openItem` (opens 012's Details), `refresh`, `fold`; footer text of what loads (FR-010). Depends on T010, T011, T014.
- [x] T016 [P] [US1] [UI:new] `IterationPicker` in `src/webview/components/TimelineHeader/` or its own folder per the board: by team with dates, several ticked, "no dates", Reset to current sprints. Stories: by team, no dates, several ticked. Self-check: ui-check.
- [x] T017 [P] [US1] [UI:port] `TimelineHeader` (old `TimelineHeader.tsx`; `Button`, `DensityToggle`) in `src/webview/components/TimelineHeader/`: title, picker slot, Refresh, density, no repeated dates. Stories: loading. Self-check: ui-check.
- [x] T018 [P] [US1] [UI:port] `TimelineAxis` + `NowLine` + brackets (old `Axis.tsx`) in `src/webview/components/TimelineAxis/`: weekends on/off, gap days hatched without text, stacked brackets hugging their label, current in 2 px `--link`, days left for a current one. Stories. Self-check: ui-check.
- [x] T019 [P] [US1] [UI:port] `TimelineRow` (old `WorkItemRow`, `Label`, `Bar`, `Mark`) in `src/webview/components/TimelineRow/`: normal (two lines), compact (one line, state-coloured badge), approximate, loading, dimmed, flashed, next step by station colour (`--warning-fg`, `--link`, `--fg-muted`), completion badge, Proposed hatched. Stories. Self-check: ui-check.
- [x] T020 [P] [US1] [UI:port] `TimelineSection` (old `Sections.tsx`) in `src/webview/components/TimelineSection/`: open, folded with summary ("4 items · 2 need you"; "3 Done · 1 Removed" by state), empty; label colours blue (IN PROGRESS) and green (DONE). Stories. Self-check: ui-check.
- [x] T021 [US1] [UI:port] `TimelineFooter` in `src/webview/components/TimelineFooter/` (loading text; asleep list slot for US5) and the page `src/webview/timeline/` (`index.tsx`, `App.tsx`, `page.css`) with the screens first load (skeletons), empty, no dates, normal, compact in `Screens.stories.tsx`; `App.browser.test.tsx` (rows appear, RefBadge click sends `openItem`, picker sends `chooseIterations`). Depends on T016–T020. Self-check: ui-check.

**Checkpoint**: commit "014 US1".

---

## Phase 4: User Story 2 - Pull requests and tasks (P2)

**Goal**: FR-005 to FR-008. **Independent test**: plan check 2.

- [x] T023 [P] [US2] Test first, then port `prLifecycle`, `phaseLayout` and `pullRequestPhases` to `src/core/timeline/phases.ts`: Implementation → Draft → Review → Ready to merge → merged or what the merge still needs; dates from threads (API-PR-4), iterations (API-PR-5), builds (API-BLD-2); unknown drawn approximate; abandoned not drawn; marks (push, ci, reviewer, vote, comment, autoComplete, conflict, finish) with rest/hover split (FR-005, TIMELINE-17, 27, 33, 52).
- [x] T024 [P] [US2] Test first, then port `codingStart` to `src/core/timeline/codingStart.ts`: earliest of the first commit and the task's activation (TIMELINE-20, TIMELINE-39); "task to do" hatched from creation, "task in progress" from activation (TIMELINE-15).
- [x] T025 [US2] Extend `viewModel.ts` and `states.ts`: item children (PRs, then tasks without PR, TIMELINE-18), a task with a PR shown through the PR row, task without PR as in progress (with `createPr`), to do or done (faded); "In review" dashed span for an item InProgress after a PR publication, by category (generalized TIMELINE-36); auto-expand rows that need the user (FR-012); tests. Depends on T023, T024.
- [x] T026 [US2] `timelineStore.ts` (+ tests): per PR threads, iterations and builds once, keyed by last commit + votes + draft; a closed PR once per session; `hoverPr` reads commits and the task's updates once (FR-006, SC-003); expansion persisted per id (FR-008). Wire `expand`, `hoverPr`, `openPr`, `createPr` (008's flow), in `timelinePanel.ts`. Depends on T001, T025.
- [x] T027 [P] [US2] [UI:port] `TimelineChildRows` (old `ChildRows`, `Action`, `PRSideInfo`; `Tooltip` instead of `Popover`, `Avatar` for reviewers) in `src/webview/components/TimelineChildRows/`: PR and task rows, events at rest (✕ failed CI, ⚠ conflicts) and on hover or focus, reading, failed ("History could not be read"), merged faded, linked task; Create pull request action. Stories. Self-check: ui-check. From US1: compact PR rows are too tall (≈50 px, bars ≈6 px; `--bar-h` in `TimelineRow.module.css`); phase colours are picked by label prefix in `TimelineRow` (move into the span data); the page posts `openPr {key: String(prId)}`, so match the host key.
- [x] T028 [US2] [UI:port] Expand and collapse in `TimelineRow` and the page (click, keyboard, Collapse all in the header), persisted; stories and browser test (expand sends `expand`, hover sends `hoverPr` once). Self-check: ui-check. Depends on T026, T027.

**Checkpoint**: commit "014 US2".

---

## Phase 5: User Story 3 - Waiting for my review (P3)

**Goal**: TIMELINE-11, TIMELINE-55. **Independent test**: plan check 4.

- [x] T029 [US3] Test first, then add WAITING FOR REVIEW to `sections.ts` and `viewModel.ts`: each PR waiting for the user's review (009) as a row from its publication to now with Checkout; folded summary "2 waiting" or "none waiting".
- [x] T030 [US3] Route `checkout {key}` to 009's review checkout in `timelinePanel.ts` (no new write, FR-007).
- [x] T031 [US3] [UI:port] Review rows and the Checkout button in `TimelineChildRows`/`TimelineSection`; stories (open, folded, none waiting); browser test (Checkout sends `checkout`). Self-check: ui-check.

**Checkpoint**: commit "014 US3".

---

## Phase 6: User Story 4 - Reading comfortably (P4)

**Goal**: FR-008. **Independent test**: plan check 5.

- [x] T032 [US4] Apply options in `viewModel.ts` (group completed, PR events always visible with commits read for visible rows, show weekends, dim completed) and persist `zoom`, `density` and options through `setOption` into the `romeo-azdo.timeline.*` settings; tests.
- [x] T033 [P] [US4] [UI:port] `OptionsPanel` (switches) and `TimelineLegend` in `src/webview/components/TimelineOptions/` and `TimelineLegend/`; zoom controls (− + reset, wheel with the modifier) in `TimelineHeader`, zoom at limits; sticky labels. Stories. Self-check: ui-check.
- [x] T034 [US4] Browser test: zoom applies at once; an option toggle redraws with no request; folds are remembered.

**Checkpoint**: commit "014 US4".

---

## Phase 7: User Story 5 - Forgotten work, opt-in (P5)

**Goal**: FR-009. **Independent test**: plan check 6.

- [x] T035 [US5] Test first, then `src/core/timeline/asleep.ts`: with `asleepAfterDays` > 0, an InProgress item whose fields and tasks (`System.ChangedDate` of the item or a task) were not updated for that many working days gets `asleep` on the spans without update; off at 0 (TIMELINE-8, TIMELINE-51).
- [x] T036 [US5] [UI:port] zZ mark in `TimelineRow` and the asleep list in `TimelineFooter`; a click flashes its row. Self-check: ui-check.

**Checkpoint**: commit "014 US5".

---

## Phase 8: Polish

- [x] T037 Check all states in dark and light and with reduced motion (FR-011); run plan checks 1 to 7 and note request counts (SC-002, SC-003). States checked 28 Nov 2026 (94 stories, dark and light, reduced motion: nothing animates; options story frame and favicon 404 fixed). Pending: plan checks 1–7 and request counts in the real extension.
- [x] T038 Docs: `src/core/timeline/README.md` and the READMEs of the new components, `docs/design-system.md` (amber text token, RefBadge), the feature list in the main README.

---

## Follow-up: resizable label column

- [x] T039 [UI:variant] Design the resize handle of the pinned label column. Approved 28 Nov 2026: boards "Timeline: resizable label column · dark / · light", page Sprint timeline, canvas https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#page-timeline. Rest 1 px frost edge; hover 2 px `--ring`; drag and focus add a 16 % `--ring` band; 8 px hit area; min 200 px, max 60 % of the panel; double-click or Enter resets to 300 px; Esc cancels; separator with arrows 16 px, Home/End; one width per user (global state) for both densities; no width number while dragging.
- [x] T040 [UI:variant] Implement T039: `LabelResizer` (separator, drag, keys, Esc, double-click), pure rules in `core/timeline/labelWidth.ts` (clamp 200 px to 60 %, 16 px keys), `setLabelWidth` message, one width in global state (`romeo-azdo.timeline.labelWidth`) sent to the page in the shell's `data-label-width` so the first render uses it. Tests: clamp and keys, host persists and sends, browser drag/keys.

---

## Follow-up: Refresh while busy

- [x] T041 [UI:variant] Design the busy state of the timeline header's Refresh icon button. Approved 28 Nov 2026: boards "014 follow-up: Refresh while busy · dark / · light", page Sprint timeline, canvas https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#page-timeline. While `loading` (first load, Refresh, re-read after a project change): only the glyph turns, 360° per 0.9 s linear (the footer spinner's timing), `--link`, not dimmed, no hover fill, default cursor; when loading ends it finishes its current turn. title and aria-label "Refreshing…"; `aria-disabled` (not `disabled`) so focus stays, presses ignored; toolbar keeps `aria-busy`. Reduced motion: no rotation, no pulse. Collapse all stays disabled.
- [x] T042 [UI:variant] Implement T041: a busy state on the icon `Button` used by `TimelineHeader`'s Refresh, with stories (idle, hover, focus, busy, busy focused, reduced motion) in dark and light; ui-check against T041.

## Follow-up: sprint chip and corner controls

- [x] T043 [UI:new] Design the SprintChip on line 2 and the corner cell controls. Approved 28 Nov 2026: boards "014 follow-up: sprint chip and corner controls · dark / · light", page Sprint timeline, canvas https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#page-timeline. Chip first on line 2, only with 2+ iterations drawn, not in Compact; corner: Fold / Unfold one level and Today (mini Button, 24 px, calendar-1 glyph); Collapse all leaves the header.
- [x] T044 [UI:new] Implement T043's `SprintChip` in `src/webview/components/SprintChip/` (pure short form rule with tests; current / finished / not started / no dates; native title) and use it in `TimelineRow` line 2 (Normal only, 2+ iterations; Compact RefBadge title gets the sprint line). Stories; ui-check.
- [x] T045 [UI:new] Implement T043's corner controls in the page's `.tl-axis-label`: Fold one level / Unfold one level (new glyphs) and Today (scroll to today), each disabled per the board, all while loading; `role="toolbar"`. Browser test. ui-check.
- [x] T046 [UI:variant] `Button` `mini` to 24 px (stories, 013 Create PR still fits); remove Collapse all from `TimelineHeader`. ui-check.

---

## Dependencies

Phases in order; US3–US5 need only US1. T013←T012; T015←T010, T011, T014; T021←T016–T020; T026←T001, T025.

## Follow-up: chip, hover, footer, drag to pan

Board "014 follow-ups: chip, hover, footer · dark / · light", page Sprint timeline, canvas https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#page-timeline. Approved 28 Nov 2026: A option 2, B variant 1, C and D as drawn.

- [x] T047 [UI:variant] Design the four changes (board above).
- [x] T048 [UI:variant] `SprintChip` as plain text (A option 2): calendar glyph + "S12" in line 2's meta font, no box, no blue; finished `--fg-subtle`, current `--fg` 500, future subtle italic. Stories; ui-check.
- [x] T049 [UI:variant] Row hover (B variant 1): an 8 % tint on the label (above the frosted strip) and the lane, not the row; child rows too. ui-check.
- [x] T050 [UI:variant] `TimelineFooter` always shown (C): loading; "Asleep" + sm RefBadges (ids only, click jumps, long text in the tooltip); "Nothing asleep"; "Asleep check off" at `asleepAfterDays` 0; loading with asleep items. Wraps, no "+N". Stories; ui-check.
- [x] T051 Drag to pan (D): a mouse drag over 4 px pans both axes; grab / grabbing cursor; not from buttons, links, RefBadges or the resizer; a drag cancels the next click; touch scrolls natively. Browser test.

## Follow-up: solid not-started bars and state color overrides

Setting `romeo-azdo.states.colors` (default `{}`, window scope): `{ "<org>/<project>" | "*": { "<type>" | "*": { "<state>": "#rrggbb" } } }`. Names ignore case; invalid entries are ignored; any state; no state names in code. Precedence per state: project+type, project+`*`, `*`+type, `*`+`*`, Azure DevOps' color, `--fg-muted`. Applies in every view that shows a state color.

- [x] T052 [UI:variant] Design. Approved 29 Nov 2026, folded into the boards "Sprint timeline (spec 014)" and "Whole team (spec 015)", dark and light, page Sprint timeline, canvas https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL#page-timeline. Over `--bg`: Proposed 18 %; 38 % dark / 50 % light when an earlier Proposed state of the type has the same color and neither is overridden; overridden 55 %, like in progress; In review unchanged. Proposed bars: 1 px inset edge, fg 14 % (legend swatches fg 30 %). Labels: 18 % in `--fg`; 38/50/55 % (in progress too) black or white by the fill; Implementation and Draft `--fg`. Task to do: fg 10 %, solid `--hairline-strong` edge. Not started looks like New. Only days off are striped.
- [x] T053 Tests first, then core: `core/process/stateColors.ts` parses the setting and applies it to a `ProcessModel`, marking overridden states; `processStore` applies it on read, after the cache; `notStarted: "light" | "strong" | "custom"` replaces `hatched` in the spans (with the Proposed color for Not started); span colors normalized with `hex` (they arrive without `#`). Tests: each precedence level, case, invalid values, no override, setting change without a request, same-named state in two types and two projects.
- [x] T054 Setting reader, `package.json` schema, and a redraw of all views when it changes (no request).
- [x] T055 [UI:variant] Implement T052 in `TimelineRow`, `TimelineChildRows`, `TimelineLegend`, App `legendStates`, fixtures and stories. Confirm that VS Code 1.95 supports the relative color expression (`color(from …)`), with a fallback of 4.5:1 or more. ui-check in dark and light (label contrast 4.5:1). T053 kept today's look: undo in `parts.tsx` (`--c` skipped), App `legendStates` (muted) and the stories and fixtures (color removed).
- [x] T056 Docs: README settings, spec (US1-3, US2 and FR-004 still say "hatched"), component READMEs. `npm run check`. Test org: override Approved for one type; only that type changes, in every view. _2026-11-29: docs and `npm run check` done; ui-check passed (no mismatches, labels 4.5:1 or more). 2026-12-03: the owner's test-org check passed._
