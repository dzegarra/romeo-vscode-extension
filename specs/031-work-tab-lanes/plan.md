# Implementation Plan: Work tab lanes

**Branch**: `main` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

## Summary

A webview-only redesign of the sidebar's Work tab, plus one small host change. Each sprint becomes a lane coloured by its first team (FR-001–003); SprintGroupHeader becomes two lines with a hover swap between the user's cards and the whole sprint (FR-004–008); a folded lane hides every card and says "N cards hidden" (FR-009). The DensityToggle leaves the Work tab: a card's compact state is per card (FR-010), and the two toolbar buttons fold one level per press, decided by a pure function (FR-011–013). The host only adds the teams' colours to the group header and stops sending `keepWhenFolded`. Reference: board "Work tab · 300 px · dark" and its note "work-about" (approved 5 Dec 2026).

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: none new. Motion presets from `src/webview/motion.tsx` (`DURATION.fast`, `EASE`, `FOLD`, `CARD_FOLD*`).
- **Storage**: webview state (`UiState`): `density` is removed and `compact?: number[]` added (work item ids shown compact, pruned to listed ids, so it is bounded by the list: no 200 cap, which would break Collapse all cards on long lists). `unfolded` keeps only the PRs tab's `pr:` keys.
- **Performance Goals**: 0 requests (FR-015). Team names and sprint counts are in the model already.
- **Scale**: a few to ~20 sprints, up to a few hundred cards.

## Constitution Check

- I: no type, state or field names; the level logic works on backlog-agnostic card and sprint data.
- II: no team colour → palette colour from the name; no sprint counts → the user's bar; no dates → the badge stays (spec, Edge Cases).
- III: no write. IV: no request. V: no new API fact. VII: nothing new leaves the extension.
- VI: the level decision (`foldLevels.ts`) and the lane colour (host view model) are pure and unit tested.
- VIII: spec changes 010 FR-013, 019 FR-006 (withdrawn for Work) and 019 FR-014; the spec says so.
- IX UI: every row below has a path and a reference; the design is approved (no blocking design task). Tokens only; the team colour reaches CSS as a variable (`--lane`) set inline, the 55 % and 8 % mixes are in CSS with `color-mix`.

**Gate**: passes.

## Project Structure

```text
src/core/myWork/viewModel.ts            # sprintHeader: + teams [{ name, colour (0–5), override? }]; subtitle dropped for sprints;
                                        #   + dates ("11–24 Nov") and datesFull (tooltip) + status (running | upcoming | ended | noDates)
src/core/sidebar/viewModel.ts           # stop computing keepWhenFolded (019 FR-006 withdrawn for Work)
src/webview/protocol.ts                 # GroupModel: − keepWhenFolded
src/webview/components/SprintGroupHeader/   # two lines, boxed fold button, hover swap, badge tooltip, stuck one-liner; README, stories, browser test
src/webview/components/SprintGroup/     # lane frame and colour, folded line "N cards hidden", − kept; README, stories
src/webview/components/SprintTree/      # gap between lanes; README levels unchanged
src/webview/components/Progress/        # width tween of the fill (CSS transition, none with reduced motion)
src/webview/myWork/foldLevels.ts        # new, pure: nextCollapse / nextExpand + apply, with foldLevels.test.ts
src/webview/myWork/WorkTab.tsx          # − DensityToggle, level buttons, per-card compact, legacy density migration, hidden counts
src/webview/myWork/taskLists.ts         # allTasks reused by foldLevels
src/webview/myWork/App.tsx              # UiState: − density, + compact; unfolded doc: pr: keys only
src/webview/myWork/page.css             # − the 319 px container query; the group is "work-toolbar__levels"
src/webview/myWork/Screens.stories.tsx  # Work stories updated (Compact ones become per-card compact), new lane stories
src/webview/myWork/App.browser.test.tsx # density tests rewritten as per-card and level tests
docs/design-system.md                   # rows SprintGroup, SprintGroupHeader, SprintTree, DensityToggle (Timeline and PRs only)
```

The DensityToggle component stays: the timeline header and the PRs boxes use it.

**UI**:

| Component / screen                             | Path         | Reference                                                                                   | States                                                                                                 |
| ---------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| SprintGroup (lane)                             | [UI:variant] | board "Work tab · 300 px · dark", note "work-about" (approved 5 Dec 2026, design task done) | running, upcoming, ended, no dates, shared, folded, empty, loading, all hidden by filters, Other items |
| SprintGroupHeader                              | [UI:variant] | same                                                                                        | rest, hover, no sprint counts, no dates, stuck, loading                                                |
| Work toolbar                                   | [UI:variant] | same                                                                                        | each of the six labels, both disabled                                                                  |
| WorkItemCard, ClosedRow, Progress, Badge, Hint | reuse        | Storybook                                                                                   | as built                                                                                               |

## Decisions

- **Lane colour on the host**: `sprintHeader` already has `g.teams`; it adds `teams: { name, colour, override? }[]` using `teamColour(name)` and `teamColorOverride` (the same as the card's TeamBadge). The header takes `teams[0]`; the lane sets `style={{ "--lane": override ?? "var(--team-N)" }}`. Rejected: computing the colour in the webview (the settings are on the host).
- **Hover swap**: CSS `:hover` on the header root drives a `data-hover` state in React (needed to swap the Progress props and the count); both faces of the badge slot and of the count are always drawn, stacked in one grid cell (the slot never resizes), and roll by CSS at `DURATION.medium`: the resting face fades out upwards while the hover face rises from below, reversed on leave; reduced motion: opacity only. The Progress keeps the same four layers in both states, so its fill tweens (`width`, `left`, `opacity`) at the same 200 ms.
- **Badge tooltip**: `Hint` around the Badge with `datesFull` ("Mon 11 Nov – Fri 24 Nov 2026"); the progress tooltip stays on the bar.
- **Stuck one-liner**: `data-stuck` already exists on the head; CSS hides line 2 and shows a compact count on line 1 while stuck (no second render).
- **Folded lane**: the body is `AnimatePresence`: the `FOLD` body, or a `motion.div` that fades in (`opacity`, `DURATION.fast`) with "N cards hidden" (N = `cards.length + closed.length`; "1 card hidden"). The `kept` prop and its CSS go.
- **Per-card compact**: `isCompact(id) = ui.compact.includes(id)`. Click/Enter/Space behave as today's compact mode, always on (010 FR-013). Pruned to listed ids in the existing prune effect.
- **Legacy density**: on the first model with groups, if the saved state still has `density: "compact"`, set `compact` to every listed id except the `wi:` keys of `unfolded`, then drop `density` and those keys. Read through a cast of the saved state; the type no longer has the field.
- **Levels** (`foldLevels.ts`): input = groups, `folds`, `compact`, task lists; visible = cards of open sprints, plus closed cards when `closed:<key>` is open. `nextCollapse`: "tasks" if a visible normal card has an open task list, else "cards" if a visible card is normal, else "sprints" if a sprint is open, else none. `nextExpand`: "sprints" if a sprint is folded, else "cards" if a visible card is compact, else "tasks" if a visible normal card with tasks has its list closed, else none. `apply(level, dir)` returns the `UiState` patch over every listed card or sprint (`allTasks` for tasks, all ids or `[]` for `compact`, `group:<key>` for sprints); never `closed:` keys. Labels from a table (FR-012).
- **Bulk fold motion**: one state change makes every lane/card animate in the same frame with its own preset; no `CHILD_STAGGER` here. A test checks that the cards' exit transitions have no delay.
- **Toolbar width**: drop the `@container (max-width: 319px)` rule; at 260 px the search box shrinks (its min width allows it).
- **Ungrouped (US4) on the host**: `buildViewModel` takes `ungrouped`; with it, `oneGroup` joins the open cards of every sprint and "Other items", sorts them once with `sortCards` (each card keeps its own group's team), and puts every closed card in the same group, key `all` (`UNGROUPED_KEY`). The sidebar model says `work.ungrouped: true`. Rejected: joining in the webview (the sort needs the raw cards and the process).
- **Ungrouped in the page**: `WorkTab` draws the group's cards and its "N closed" row in a `ul.work-flat` (role `tree`, the lanes' card gap) instead of `SprintTree`/`SprintGroup`; `FoldInput.ungrouped` makes every group open and drops the sprint level. Setting read by `cardsUngrouped()` (anything but `false` is on), in `affectsSidebar`.
- ui-check: Work stories in dark and light at 300 px against the board (dark); light by tokens.

## Data

```ts
// GroupModel["header"] for sprints (SprintGroupHeaderProps)
teams?: { name: string; colour: number; override?: string }[]; // first = lane colour
status?: "running" | "upcoming" | "ended" | "noDates";       // edge 100 % or 55 %
dates?: string;      // "11–24 Nov", the hover face of the badge
datesFull?: string;  // the badge tooltip
// − subtitle (sprints); Other items keeps no second line (FR-003)

interface UiState { compact?: number[]; /* − density */ }
// US4: SidebarViewModel["work"].ungrouped?: true; ViewModelInput.ungrouped?: boolean
type Level = "tasks" | "cards" | "sprints";
```

## Messages

None new. `keepWhenFolded` leaves `GroupModel`.

## Checks

1. Test project with two followed teams and overlapping sprints: lanes in each team's colour, upcoming/ended at 55 %, shared sprint tooltip names both.
2. Hover a header: dates replace the badge, bar shows the sprint, crossfade; with reduced motion, fade only.
3. Fold a sprint holding the working-on card: every card goes, "N cards hidden" fades in; Space, ←, → from the keyboard.
4. Collapse ×3 and Expand ×3 from a mixed state: labels and disabled states as FR-011–012; at 260 px both buttons visible.
5. Saved state with `density: "compact"` from the previous version: cards start compact, then fold per card.
6. Request log: no added request per refresh.
7. Dark and light themes, 300 px, ui-check on the Work stories.
8. US4: setting on (default) with cards in two sprints: one list, no lane, in progress first across sprints, one "N closed" row; search and filters as before; Collapse stops at compact cards; turned off, the lanes come back without a reload.
