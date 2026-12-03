---
description: "Tasks of 021: Sidebar polish"
---

# Tasks: Sidebar polish

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: `src/core/` modules test first (constitution VI); browser tests in `src/webview/components/cards.browser.test.tsx` and `src/webview/myWork/App.browser.test.tsx`.

**Organization**: a port: one task per story where the files allow, plus Polish. No canvas round: every UI task is a faithful `[UI:port]` (reference: the old component named), except the RefBadge abbreviation, a `[UI:variant]` checked in its story (owner, 2026-12-03). `OLD = /home/dzegarra/Projects/vscode-azdo-workitems`, `WS = OLD/src/webview-shared/components`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- Every task ends with `npm run check` (oxlint, types, tests) and `npx oxfmt` on the changed files. Every UI task also ends with Self-check: ui-check at 300 px, dark and light.

---

## Phase 1: Setup

- [x] T001 Setting `romeo-azdo.reviews.dueSoonHours` (number, default 6, minimum 0) in `package.json` and `docs/guide/settings.md` (`check:settings-doc`) (plan Messages).

---

## Phase 2: User Story 1 - The old look (P1) 🎯 MVP

**Independent Test**: sidebar in dark and light next to the old one: colours and fonts match; Now → PRs: the underline slides.

- [x] T002 [US1] [UI:port] Palette and fonts (FR-001, plan Decisions Palette, Fonts): the values of `OLD/media/webview/look-old.css` into `BASE` of `design/tokens.ts` for dark and light (globally, no opt-in class), then `npm run design:build` for `src/webview/tokens.css`; replace `@fontsource-variable/inter` and `jetbrains-mono` with `@fontsource/ibm-plex-sans`, `@fontsource/space-grotesk`, `@fontsource/ibm-plex-mono` (`package.json`, font imports; mapping as `OLD/media/fonts.css`); CSP `font-src` stays the webview. Reference: old sidebar. Self-check: ui-check (sidebar, timeline, Details stories).
- [x] T003 [US1] [UI:port] Tabs, capitals, SprintStrip (FR-002–FR-004): `src/webview/components/SidebarTabs/` takes the Motion `layoutId` underline of `OLD/src/views/sidebar/webview/components/Tabs.tsx` and `OLD/media/webview/tabs-now-track.css` (SPRING 500/40, no bar padding, no inset, no transition under reduced motion via the `motion` helper); uppercase + 0.04em on group labels and iteration names (`SprintGroupHeader`, `NeedsYouQueue`, card group labels; CSS only); delete `src/webview/components/SprintStrip/`, `src/core/sidebar/strip.ts` (+ test), its export in `components/index.ts`, its model in `src/webview/protocol.ts` and its use in `src/webview/myWork/App.tsx`. Browser tests: US1 scenarios 1–2. Self-check: ui-check.
- [x] T004 [US1] [UI:variant] RefBadge abbreviation (FR-005, plan Decisions Abbreviation): test first, then new `src/core/cards/refAbbrev.ts` (initials for two or more words, else the whole name; a PR is "PR"; no type names, constitution I); optional `abbrev` prop on `src/webview/components/RefBadge/` between icon and ID, the type name as tooltip; the sidebar passes none (022 turns it on). Stories: item and PR, with and without. Browser test: US1 scenario 3. Self-check: ui-check; the owner checks the stories.

---

## Phase 3: User Story 2 - PR cards as the old ones (P1)

**Independent Test**: a review due tomorrow is blue, not amber; a PR with a failed build shows the failing step and its message.

- [x] T005 [US2] API check (constitution V, plan Decisions Tests and coverage), test org dzegarra.visualstudio.com (free to change): on a `playground` PR with a CI run that publishes tests (and coverage, if the pipeline can), call `test/runs?buildUri=vstfs:///Build/Build/{id}`, `test/runs/{id}/statistics` and `vstmr.dev.azure.com/{org}/{project}/_apis/testresults/codecoverage?buildId=` (7.1-preview.1), starting from `OLD/src/azdo/azdoBuilds.ts` and `OLD/src/ci/coverage.ts`; record each as `API-TST-*` facts (date, project, host, scope, answer shape, empty case) in `docs/azure-devops-api.md`. If coverage cannot be read with the extension's sign-in, record why, drop coverage from FR-007 in spec.md and from T007. Blocks T006–T008.
- [x] T006 [US2] Data (FR-006, FR-007, FR-012, plan Data, Performance Goals): test first throughout. `iterationChanges` in `src/azdo/endpoints/pullRequests.ts` (API-PR-5, `$top=limit+1`, "N+" capped); new `src/azdo/endpoints/tests.ts` (`testRuns`, `runStatistics`, `coverageSummary`, per T005's facts); new `src/core/ci/failure.ts` (port `failedTaskOf` of `OLD/src/ci/runDetails.ts`: first failed task by `order`, "Publish…" skipped unless only those failed; text and tip; uses API-BLD-5 timeline); `src/store/pullRequestStore.ts` keeps size, tests, coverage, failure as disk-cached parts (new iteration / finished run only; idle refresh 0, SC-003 pin in `pullRequestStore.test.ts`); unknown or failed → absent (II). Merge strategy out of the blocking list in `src/core/pullRequests/status.ts` and `next.ts` (`complete.ts` unchanged; test: US2 scenario 2).
- [x] T007 [US2] Card model (FR-006, FR-008, FR-009): test first. `src/core/cards/pullRequestCard.ts` fills `repo` (only when not the workspace repository, old foreign-repository rule), `size`, `tests`, `coverage`, `failure`, `openedAt`; `src/core/reviews/clock.ts` takes the old thresholds: due soon = time left ≤ `dueSoonHours` working hours (T001), fresh blue (`--in-flight`), soon amber, overdue red; fields in `src/webview/protocol.ts`; `src/views/sidebar.ts` reads the setting and refreshes on change. Depends on T001, T006.
- [x] T008 [US2] [UI:port] `src/webview/components/PullRequestCard/` as `WS/PullRequestCard` (normal and `CompactCard`), `WS/PRSideInfo`, `WS/ProgressBar` (clock colours), `WS/TrackStrip`: repository, size, tests summary, failure line ("Failed at {step}", error in tooltip), age as native tooltip ("Open for 3 days"), clock time in the header's first row; compact face exactly as US2 scenario 1; behind notice one line "N commits behind <target>" with a small Restart merge link, explanation as tooltip (FR-011). Port `WS/CoverageBadge` to new `src/webview/components/CoverageBadge/` (levels, unknown; no delta). Stories: unknown, failed CI, no tests, compact. Browser tests: US2 scenarios 1, 3, 4. Self-check: ui-check. Depends on T007.

---

## Phase 4: User Story 3 - Work item cards as the old ones (P2)

**Independent Test**: check out a task's branch: its row's icon animates; `git worktree add` another task's branch: that row shows the worktree icon.

- [x] T009 [US3] Card model (FR-013, FR-014, FR-016, plan Data, Decisions Segment dates, Branch icon): test first. `src/core/cards/workItemCard.ts`: `links` for duplicate links both ways (API-PROC-10; port `cardModels.ts` Rule WICARD-10 of `OLD/src/webview-shared/cardModels.ts`, text "Duplicate of #67190 · Done"); segment dates on MiniTrack and TrackBars stations from the moments the models hold ("Mon 3 Dec 14:30", none when no date); `tasks[i].branch` from the task's `branchRefs` and `branchStore` `worktrees`/current branch (all names, `here` if any is checked out, `worktree`; no repository open → neither); fields in `src/webview/protocol.ts`. No new request.
- [x] T010 [US3] [UI:port] Rows and segments: `src/webview/components/TaskRow/` gets the right-aligned branch icon before the avatar as `OLD/src/webview-shared/cardParts/HereIcon.tsx` and `WS/BranchRows` (pulse loop when here, none under reduced motion; worktree icon; names as tooltip; no icon keeps the avatar's place); native date tooltips on `MiniTrack` and `TrackBars` segments (as `WS/MiniTrack`, `WS/TrackBars`); badge gap in task and PR rows to the old value (FR-015); duplicate line in `WorkItemCard` as `WS/WorkItemCard` (muted). Stories: none, linked, here, worktree, duplicate of / duplicated by. Browser tests: US3 scenarios. Self-check: ui-check. Depends on T009.

---

## Phase 5: Polish

- [x] T011 (harness checks 2–6 done 2026-12-03; check 1 passed by the owner 2026-12-03) Live check on the test org, plan Checks 1–5: old and new sidebars side by side in dark and light; a failed-build PR with tests (and coverage); review clock colours; no "Require a merge strategy" status (SC-002); branch here / worktree / duplicate line; request log (idle refresh adds 0). Results in plan.md, condensed.
- [x] T012 `npm run check`, `npx oxfmt` on changed files, `npm run design:build`; docs/design-system.md updated for the new palette, fonts and tab underline.

---

## Dependencies & Execution Order

- T001 before T007. US1 (T002 → T003 → T004) first: the look changes every later screenshot.
- US2: T005 blocks T006–T008; T006 → T007 → T008.
- US3: T009 → T010; independent of US2 but after US1.
- Polish after all stories.

## Implementation Strategy

MVP is US1 (the look). Then US2, then US3, each in its own chat with Sonnet sub-agents per task.
