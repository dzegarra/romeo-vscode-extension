---
description: "Tasks of 022: Sprint timeline polish"
---

# Tasks: Sprint timeline polish

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/timeline` modules test first (constitution VI); browser tests beside the components.

**Organization**: by story. Three `[UI:variant]` items (two-line row, merged bracket, picker) need a canvas design (the owner-described changes of T022, T027 do not) and the owner's approval before their code; the rest are `[UI:port]` or CSS fixes. `OLD = /home/dzegarra/Projects/vscode-azdo-workitems`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- Every task ends with `npm run check` (oxlint, types, tests) and `npx oxfmt` on the changed files. Every UI task also ends with Self-check: ui-check, 300 px, both themes.

---

## Phase 1: Setup

- [x] T001 Settings `romeo-azdo.timeline.mergeSprints` (default true) and `romeo-azdo.timeline.showReviews` (default true) in `package.json` and `docs/guide/settings.md` (`check:settings-doc`); read both in `src/store/timelineController.ts` and pass them to the view model (plan Messages).
- [x] T002 Types of plan Data in `src/core/timeline/types.ts` (`RowLabel` parts, `Bracket.names`, `TimelineRow.note`, section id `reviewed`, `PersonSection.teams`).

---

## Phase 2: User Story 1 - Rows that say what they are (P1) 🎯 MVP

**Independent Test**: Scrum and Basic project at 300 px: `[icon] PBI 123 · Sprint 3 · Committed` / title; PR rows add `[icon] PR 45`; first group reads PLANNED; compact unchanged.

- [x] T003 [US1] [UI:variant] Design the two-line first column on the canvas with `/ui-design` (`ui-designer`, Opus): WI, PR row, no sprint, compact unchanged; owner approves; record the board and canvas link here. Blocks T005. Approved 3 Dec 2026: board "Timeline · Label column, rows and Refresh", page Sprint timeline, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL.
- [x] T004 [US1] Model (FR-001, FR-002): test first. `src/core/timeline/viewModel.ts` fills the label's line-1 parts (abbreviation from 021's `refAbbrev`, PR part on PR rows, sprint, state; none for compact); `src/core/timeline/sections.ts` titles the `inProgress` group "Planned".
- [x] T005 [US1] [UI:variant] Two-line first column in `src/webview/components/TimelineRow/` using `RefBadge` with `abbrev` (021); compact keeps the one line. Reference: T003's board. Stories: WI, PR row, no sprint, compact. Browser tests: US1 scenarios. Self-check: ui-check. Depends on T003, T004.

---

## Phase 3: User Story 2 - Pull requests to review (P1)

**Independent Test**: test org with one PR waiting for the user and one they approved: a row under each group, no Checkout; option off: both groups go and no reviewed read is made.

- [x] T006 [US2] API check (constitution V, plan Constitution V): on the test org (free to change) record a `VoteUpdate` thread fixture (API-PR-12) in `docs/azure-devops-api.md` and a fixture file; confirm API-PR-15 accepts `minTime` at the axis start. Blocks T007.
- [x] T007 [US2] Data (FR-003, FR-005, SC-004): `src/store/pullRequestStore.ts` widens the closed-by-reviewer `minTime` to the axis start, reads vote threads per reviewed PR (closed: disk cache; active: on a new iteration only); `timelineController.ts` makes no review read when `showReviews` is off; unknown or failed → absent (II). Test first, pin the read count (SC-004).
- [x] T008 [US2] Review rows (FR-003, FR-004): test first. New `src/core/timeline/reviewRows.ts` ports `OLD/src/pullRequests/reviewedTimeline.ts` and `reviewDue.ts` (span publication → my vote, vote mark, thin line to close or now, "✓ merged Mon 3" / "abandoned Mon 3") with the time note from 021's `core/reviews/clock.ts` (fresh, soon, overdue, closed); `sections.ts` adds "Waiting for review" and "Reviewed by you" (folded first, empty groups hidden, a PR shown once); `viewModel.ts` drops the checkout action for these rows. Depends on T002, T007.
- [x] T009 [US2] [UI:port] Review rows and groups in `src/webview/components/TimelineRow/` and `TimelineSection/`: port `ReviewRows` and `FoldSection` of `OLD/src/views/timeline/webview/components/Sections.tsx` and `WorkItemRow.tsx`, right-aligned note where Checkout was; tokens only. Stories: waiting fresh/soon/overdue, reviewed, merged, abandoned. Reference: OLD review rows. Self-check: ui-check. Depends on T008.
- [x] T010 [US2] [UI:port] "Display your PRs to review" switch in `src/webview/components/TimelineOptions/` as `OLD/src/views/timeline/webview/components/TimelineHeader.tsx`, writing `showReviews`. Stories: on, off. Self-check: ui-check. Depends on T001.

---

## Phase 4: User Story 3 - A header that fits (P2)

**Independent Test**: three teams with "Team N Sprint 3" on equal dates: one bracket "Sprint 3" by default, three with the setting off; 120 iterations fit the window; 22 ticked keep the button on one line.

- [x] T011 [US3] [UI:variant] Design the merged bracket and the Iterations picker (120 items, 22 ticked, filtered, empty filter) on the canvas with `/ui-design`; owner approves; record boards and links here. Blocks T014, T016. Approved 3 Dec 2026: boards "Timeline · Iterations" (merged bracket, button) and "Timeline · Iterations picker", page Sprint timeline, https://claude.ai/artifact/3EjYopovZXg6qEwMP5KSzL.
- [x] T012 [US3] Merge (FR-006): test first. New `src/core/timeline/sprintMerge.ts` (group by equal start and finish dates, shared-words label per plan Decisions, "N sprints" else, names for the tooltip, current if any member is, one lane); `axis.ts` uses it when `mergeSprints` is on. Depends on T001, T002.
- [x] T013 [US3] Picker model (FR-007): test first. In `src/core/timeline/peoplePicker.ts` neighbours or a new `iterationPicker.ts`: filter (every word matches name or team), ticked first, button text "Iterations N".
- [x] T014 [US3] [UI:variant] Merged bracket in `src/webview/components/TimelineAxis/` (native tooltip of full names, current accent with days left, setting off = stacked brackets). Reference: T011's board. Stories: merged, nothing shared, current, off. Self-check: ui-check. Depends on T011, T012.
- [x] T015 [P] [US3] [UI:port] Mine / Whole team switch first in the header's right group in `src/webview/components/TimelineHeader/` (FR-008). Stories: Mine, Whole team. Self-check: ui-check.
- [x] T016 [US3] [UI:variant] `src/webview/components/IterationPicker/`: max height = window minus header, inner scroll, filter box, ticked first, one-line button. Reference: T011's board. Stories: 120 items, 22 ticked, filtered, empty filter (SC-003). Self-check: ui-check. Depends on T011, T013.

- [x] T022 [US3] Picker second list (FR-013), owner-described, no canvas: in `src/webview/components/IterationPicker/` ticks and Reset change a draft; "Apply" (footer, beside Reset) posts one iterations message and closes; closing drops the draft; width +30 px; max height `min(75vh, window − header)`; current iterations: bold date range, "Current" badge removed. Browser test: ticks post nothing, Apply posts once. Stories: draft, applied. Self-check: ui-check.
- [x] T023 [US3] Loading note (FR-014): `src/store/timelineController.ts` sets the footer's loading state before every timeline read (iterations, scope, refresh), cleared when drawn; browser test in `App.browser.test.tsx`.

---

## Phase 5: User Story 4 - Find the row (P2)

**Independent Test**: click an ID in the footer: the row scrolls into view and flashes for 10 s, also under reduced motion.

- [x] T017 [US4] [UI:port] Flash (FR-009): port `row-flash` / `row-flash-long` of `OLD/media/timeline/header-legend.css` into a CSS module on tokens (no reduced-motion rule), timer 1.6 s → 10 s as `OLD/src/webview-shared/flash.ts` and `OLD/src/views/timeline/webview/timeline.tsx` (`flashRow`) in `src/webview/timeline/App.tsx` and `page.css`. Browser test: class set, then removed after 10 s. Self-check: ui-check.

---

## Phase 6: User Story 5 - Whole team headers (P3)

**Independent Test**: Whole team with someone who has items in two teams: their header names both; a day scrolled under the first column hides its OFF label; the NOW line crosses the headers.

- [x] T018 [US5] Person's teams (FR-011): test first. `src/core/timeline/teamSections.ts` fills `PersonSection.teams` from the items' area paths against the teams already read (port `OLD/src/views/board/teamBoardModel.ts` badges); none when no team matches; no request.
- [x] T019 [US5] [UI:port] `src/webview/components/PersonSection/` / `TimelineSection/`: comma-joined team names after the summary with a tooltip when cut (T018); NOW z-index above the sticky person headers (FR-010) and OFF labels on the bars' layer, clipped by the first column (FR-012), in `TimelineAxis` CSS. Stories: one team, several, none; OFF scrolled. Self-check: ui-check. Depends on T018.

---

## Phase 6b: User Story 7 - Timeline rows fixed (P1)

**Independent Test**: spec US7.

- [x] T024 [US7] Model (FR-018, FR-020, FR-021): test first. `src/core/timeline/rows.ts` and `teamSections.ts` drop Removed items; find why others' Done items have no state bars and give them the bars from the history already read (a new read only if none exists, logged against 006); `reviewRows.ts` ports `OLD/src/views/timeline/sprintTimelineModel.ts` `reviewRow` segments (`wait`/`dueSoon` publication → min(now, due), `overdue` due → now, else dashed `wait` now → due) on 021's clock.
- [x] T025 [US7] [UI:port] "Reviewed by you" unfolds from its label (FR-019): fix the fold handling of section id `reviewed` in `src/webview/components/TimelineSection/` / `src/webview/timeline/App.tsx`, browser test. Segment colours `wait`/`dueSoon`/`overdue` and the dashed forecast as `OLD/src/views/timeline/webview/components/Legend.tsx` and its CSS, on tokens. Stories: fresh, due soon, overdue. Self-check: ui-check. Depends on T024.
- [x] T029 [US7] Days off of past sprints (FR-022, SC-004): test first. `timelineController.ts` `daysOffTargets()` asks every chosen iteration of each team, not only `t.current`; `daysOffStore.ts` keys by sprint and keeps past sprints on disk (read once). Pin the read count.

---

## Phase 6c: User Story 6 - Sidebar: optional reviews, scrollbar, confetti (P2)

**Independent Test**: spec US6.

- [x] T026 [US6] Optional reviews (FR-015): test first. `src/core/sidebar/viewModel.ts` (Now tab) and `src/core/timeline/reviewRows.ts` ("Waiting for review") filter with `PrOptions.includeOptional` through 021's `core/reviews/clock.ts`; the timeline redraws on change.
- [x] T027 [P] [US6] Overlay scrollbar (FR-016) in `src/webview/components/SidebarView/`: native bar hidden, thin thumb in VS Code's `scrollbarSlider` colours over the right edge, only while the content overflows. Browser test: content width equal with and without overflow. Story: overflow, none. Also FR-023: token `page` (theme sidebar / editor background) in `design/tokens.ts` (regenerate `tokens.css`) for `html`/`body` and sticky page surfaces of the three `page.css`; components unchanged; note it in `docs/design-system.md`. Self-check: ui-check.
- [x] T028 [P] [US6] [UI:port] Confetti (FR-017): setting `romeo-azdo.cards.confettiMinutes` (default 60, 0 = off) in `package.json` and `docs/guide/settings.md`; test first, new `src/core/cards/confetti.ts` ports `OLD/src/fun/cardConfetti.ts` with the duration from the setting; `src/webview/components/WorkCard/` ports `OLD/src/webview-shared/components/WorkCard/CardConfetti.tsx` + `.module.css` on tokens, from the PR's close or the item's finish date. Stories: just finished, fading, gone. Self-check: ui-check.

---

## Phase 7: Polish

- [ ] T020 (harness checks 1, 3, 4, 8–10 done 2026-12-03; 2, 5–7 open for the owner in VS Code) Live check on the test org, plan Checks 1–10; results in plan.md, condensed.
- [x] T021 `npm run check`, `npx oxfmt` on changed files; update `docs/architecture.md` / `docs/design-system.md` only where this feature adds to them.

---

## Dependencies

- T003 → T005; T011 → T014, T016; T006 → T007 → T008 → T009; T002 before T008 and T012; T018 → T019; T024 → T025; T024 before T026 (both edit `reviewRows.ts`).
- Implement chats (owner, 2026-12-03, to save tokens): (1)–(4) done; (5) US4 + US5: T017–T019; (6) second list, timeline: T022–T025, T029; (7) US6 + Polish: T026–T028, T020, T021.
