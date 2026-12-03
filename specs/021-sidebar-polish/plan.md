# Implementation Plan: Sidebar polish

**Branch**: `sidebar-upgrade` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Port the old look (palette, fonts, sliding tab underline, capitals), the old PR card parts (repository, size, tests, coverage, CI failure, age, review clock rules, compact face) and the old work item card parts (segment dates, branch and worktree icons, duplicate lines). Remove the SprintStrip, add a RefBadge type abbreviation, and stop the merge-strategy policy from setting the PR status. OLD = `vscode-azdo-workitems`.

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: the bundled fonts change: `@fontsource/ibm-plex-sans`, `@fontsource/space-grotesk` and `@fontsource/ibm-plex-mono` replace `@fontsource-variable/inter` and `jetbrains-mono` (OLD/media/fonts.css).
- **Performance Goals** (006 budget, SC-003). Every answer is for something that can no longer change, so each goes to the disk cache:
  - Files changed: one `…/iterations/{n}/changes` read per PR per new iteration (API-PR-5). The iterations list is already read.
  - Tests: one `test/runs?buildUri=` read per finished CI run, plus `statistics` for a run with failures.
  - Coverage: one `codecoverage?buildId=` read per finished CI run.
  - Failure cause: one timeline read per failed run (API-BLD-5).
  - An idle refresh adds no request.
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

- **Palette**: the old fixed values replace the theme-read ones in `BASE` for the dark and light themes, globally (owner, 2026-12-03). Rejected: an opt-in "look" class like OLD's `body.look-old, because the owner wants one look.
- **Fonts**: IBM Plex Sans for the body, Space Grotesk for headings, tabs and sprint and iteration names, IBM Plex Mono for IDs and code, as OLD. They are bundled, so the CSP keeps `font-src` to the webview.
- **Tabs**: Motion `layoutId` indicator with OLD's `SPRING` (stiffness 500, damping 40). The bar loses its 6 px padding and the indicator its 6 px inset. Under reduced motion there is no transition (existing `motion` helper).
- **Review clock**: due soon = time left ≤ `romeo-azdo.reviews.dueSoonHours` working hours (default 6, OLD). Fresh is blue (`--in-flight` token), soon is amber, overdue is red. The time text moves to the header's first row in both densities.
- **Files changed**: `$top=limit+1` and count `changeEntries`. When there are more than the limit, show "N+ files" (OLD capped).
- **Tests and coverage**: OLD calls `test/runs?buildUri=vstfs:///Build/Build/{id}`, `test/runs/{id}/statistics`, and `vstmr.dev.azure.com/{org}/{project}/_apis/testresults/codecoverage?buildId=` (7.1-preview.1). These are verified on the test organization first. If coverage needs a different host or scope, the PR card shows tests only and the spec says why. The coverage delta is left out (no base run to compare against yet; that is 024).
- **CI failure**: OLD `failedTaskOf` takes the first failed task by `order`, skipping "Publish…" steps unless only those failed. The card text is "Failed at {step}" (or the failing test), with the error line in the tooltip.
- **Merge strategy**: excluded from the blocking list in `status.ts` and from Next. `complete.ts` keeps using it when completing.
- **Segment dates**: from the station's moments that the card models already hold (branch created, PR opened, CI finished, approved, merged). Dates are formatted "Mon 3 Dec 14:30", and a station with no date has none.
- **Branch icon**: from `workingOn` (`here`, `worktree`) and the card's `branchRefs` per task. Worktrees come from `branchStore`'s `worktrees` (git extension, no request). The pulse uses OLD HereIcon's loop, with no pulse under reduced motion.
- **Abbreviation**: the initials of the words for a name with two or more words, otherwise the whole name. A pull request is "PR".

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
