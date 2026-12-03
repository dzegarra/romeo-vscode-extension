# Implementation Plan: Sidebar polish

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Port the old look (palette, fonts, sliding tab underline, capitals), PR card parts (repository, size, tests, coverage, CI failure, age, review clock, compact face) and work item card parts (segment dates, branch and worktree icons, duplicate lines). Remove the SprintStrip, add a RefBadge abbreviation, and stop the merge-strategy policy from setting the PR status. OLD = `vscode-azdo-workitems`.

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: the bundled fonts change: `@fontsource/ibm-plex-sans`, `@fontsource/space-grotesk` and `@fontsource/ibm-plex-mono` replace `@fontsource-variable/inter` and `jetbrains-mono` (OLD/media/fonts.css).
- **Performance Goals** (006 budget, SC-003). Each answer is final, so it goes to the disk cache; an idle refresh adds no request:
  - Files changed: one `…/iterations/{n}/changes` read per PR per new iteration (API-PR-5).
  - Tests: one `test/runs?buildUri=` per finished CI run, plus `statistics` for a run with failures.
  - Coverage: one `codecoverage?buildId=` per finished run. Failure cause: one timeline read per failed run (API-BLD-5).
- **Scale**: up to about 50 PR cards and 100 work item cards in the sidebar.

## Constitution Check

- I: no type names. The abbreviation is computed from the type's own name (FR-005). The due-soon threshold is a setting, not a team rule.
- II: every new part is hidden while unknown or failed (spec, Edge Cases).
- III: no new write. Restart merge is unchanged (020).
- IV: see Performance Goals.
- V: the test-run and coverage endpoints are not verified yet, so T-US2's first step checks them on the test organization and adds `API-TST-*` ids before any card code.
- VI: abbreviation, review urgency, foreign repository, failed step, duplicate lines and segment dates are pure functions in `src/core`, with tests.
- IX UI: every row below is a faithful port, except the RefBadge abbreviation, which is a variant checked in its story with no canvas round (owner, 2026-12-03). Colours only through tokens.

**Gate**: passes.

## Project Structure

```text
design/tokens.ts, src/webview/tokens.css          # FR-001
src/azdo/endpoints/pullRequests.ts, tests.ts (new) # iterationChanges; testRuns, runStatistics, coverageSummary
src/core/pullRequests/status.ts, next.ts           # FR-012
src/core/reviews/clock.ts                          # FR-009
src/core/cards/pullRequestCard.ts, workItemCard.ts, refAbbrev.ts (new); src/core/ci/failure.ts (new)
src/store/pullRequestStore.ts                      # size, tests, coverage, failure
src/webview/components/ SidebarTabs, SprintGroupHeader, NeedsYouQueue, RefBadge, PullRequestCard,
  CoverageBadge (port), TaskRow, MiniTrack, TrackBars, WorkItemCard
src/webview/myWork/App.tsx                         # SprintStrip gone (component and model deleted)
```

**Structure Decision**: logic next to the card models it feeds; UI ported into the existing components.

**UI**:

| Component / screen          | Path    | Reference                                    | States                            |
| --------------------------- | ------- | -------------------------------------------- | --------------------------------- |
| Tokens and fonts            | port    | OLD `look-old.css`, `fonts.css`        | dark, light                       |
| SidebarTabs                 | port    | OLD sidebar `Tabs.tsx`, `tabs-now-track.css` | selected, reduced motion          |
| Group labels                | port    | OLD labels (uppercase, 0.04em)               | –                                 |
| RefBadge                    | variant | current RefBadge + abbreviation; story       | item, pr, with and without abbrev |
| PullRequestCard             | port    | OLD `PullRequestCard`, `CompactCard`         | unknown, failed CI, no tests      |
| CoverageBadge               | port    | OLD `CoverageBadge`                          | levels, delta, unknown            |
| TaskRow branch icon         | port    | OLD `cardParts/HereIcon.tsx`, `BranchRows`   | none, linked, current, worktree   |
| WorkItemCard duplicate line | port    | OLD `WorkItemCard` (WICARD-10)               | duplicate of, duplicated by       |

## Decisions

- **Palette**: the old fixed values replace the theme-read ones in `BASE` for dark and light, globally (owner, 2026-12-03); no opt-in "look" class like OLD's `body.look-old.
- **Fonts**: IBM Plex Sans body, Space Grotesk headings, tabs and sprint and iteration names, IBM Plex Mono IDs and code, as OLD. Bundled, so the CSP is unchanged.
- **Tabs**: Motion `layoutId` indicator with OLD's `SPRING` (stiffness 500, damping 40); no 6 px bar padding or indicator inset; no transition under reduced motion (existing `motion` helper).
- **Review clock**: due soon = time left ≤ `romeo-azdo.reviews.dueSoonHours` working hours (default 6, OLD). Fresh is blue (`--in-flight` token), soon is amber, overdue is red. The time text moves to the header's first row in both densities.
- **Files changed**: `$top=limit+1`, count `changeEntries`; over the limit: "N+ files".
- **Tests and coverage**: OLD's `test/runs?buildUri=`, `test/runs/{id}/statistics` and the `vstmr` `codecoverage?buildId=` read (API-TST-1 to 3). If coverage needs another scope, the card shows tests only. No coverage delta (024).
- **CI failure**: OLD `failedTaskOf`: first failed task by `order`, skipping "Publish…" unless only those failed. Text "Failed at {step}" (or the failing test), error line as tooltip.
- **Merge strategy**: out of the blocking list in `status.ts` and of Next; `complete.ts` still uses it.
- **Segment dates**: from the moments the card models hold (branch created, PR opened, CI finished, approved, merged), as "Mon 3 Dec 14:30"; none when unknown.
- **Branch icon**: from the card's `branchRefs` per task and `branchStore`'s `worktrees` (no request). OLD HereIcon's pulse loop; none under reduced motion.
- **Abbreviation**: initials of a name's words (two or more), else the whole name; a pull request is "PR".

## Data

```ts
// PullRequestCard additions
repo?: string; size?: { files: number; capped: boolean };
tests?: { passed: number; failed: number; total: number };
coverage?: { pct: number }; failure?: { text: string; tip: string };
openedAt: string; // age tooltip
// WorkItemCard
links?: { id: number; text: string; tip: string }[]; // Duplicate of / Duplicated by
tasks[i].branch?: { names: string[]; here: boolean; worktree: boolean };
```

## Messages

- Setting `romeo-azdo.reviews.dueSoonHours` (number, default 6, minimum 0).
- Settings `romeo-azdo.coverage.minimum`, `.target`, `.excellent` (number or null, default null, 0 to 100): the coverage colour; none set, no colour.

## Checks

1. Dark and light, next to the old sidebar: colours, fonts, capitals and the sliding underline match.
2. Test org, Scrum: a PR with a failed build shows the failing step, its tests and coverage; compact mode shows only the US2 parts.
3. A review due in 20 working hours is blue; one due in 4 hours is amber.
4. No PR shows "Require a merge strategy" as its status.
5. Check out a task's branch: its icon pulses. A task in a worktree shows the worktree icon. A duplicate shows its line.

**Live results (2026-12-03)**, test org, real Gateway and store:

1. Owner's check (VS Code, side by side).
2. PR 91 (Agile) with its policy builds pointed at build 87: "Failed: c" (tip "boom"), tests 2/3, coverage 50%, repo "playground". PR 22 (Scrum) at build 80: "Failed at Seeded check". Seeded failed PRs name deleted builds (404): none shown.
3. Clock on PR 91's date (1 day, 6 h): 4 h after = fresh, 20 h after = soon, 30 h = overdue.
4. 37 PRs, 5 projects: none shows it. With a temporary blocking policy and PR (removed), the rejected evaluation left status "CI running" and Next unchanged.
5. Duplicates 16/17: "Duplicated by #17 · Active", "Duplicate of #16 · Resolved". Task branch (faked git): here, worktree, none.
6. First refresh (Agile): 10 size, 10 tests, 8 coverage, 2 failure reads; idle: 1 list, 0 more.
