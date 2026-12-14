# Implementation Plan: Capacity planner UX

**Branch**: `051-capacity-planner-ux` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/051-capacity-planner-ux/spec.md`

## Summary

Six changes to the Capacity planner page. US1–US5 are webview work: fold state kept in the planner options, a green tone for `LoadMeter`, a team column in `PeopleBoard`, and a scroll-to-today helper for the board and for Members capacity. US6 replaces 045's Apply (preview, confirm) with one host message per paused edit, `writeShared`, which reads only the touched Team Sprint capacities, tests them against the screen's base values, writes, records a Changes group, and updates the capacity cache without a reload. The Release planner's Changes button and `ChangeLogPanel` move into `CapacityHeader`; the page already gets `changes` and the lock (`usePlannerWrite`).

## Technical Context

Shared stack: docs/architecture.md. Nothing new.

**Performance Goals**: folds, colours, column and scroll: 0 requests. A write: 2 GETs per touched Team Sprint capacity + 1 PUT/PATCH per person there (spec FR-016). Today's `afterWrite` (clear the capacity cache, reload the plan) goes: it would cost a full capacity read per edit.

**Scale/Scope**: up to 10 teams × 6 sprints × 30 people; a wheel gesture is one write (1.5 s pause).

## Constitution Check

- I Any process: activity names come from the process (folds are keyed by the names read); nothing process-specific is added. ✅
- II Unknown means silent: no green without a capacity read (FR-005); an unreadable page is not written (as 045). ✅
- III Read first, write on purpose: each edit is an explicit action, `writeShared` is a lock-gated write (`isWrite`), with the base test in place of 045's preview test, and Undo. No preview: an owner decision (spec, US6), recorded in Complexity Tracking. ✅
- IV Request budget: counts above; the targeted cache update replaces a full reload. ✅
- V Verified facts: uses 045's verified capacity facts (API-TEAM-19, -21, -23) only. ✅
- VI Pure logic: touched sprints, base test, fold keys, scroll position and the green rule live in `src/core` or are pure helpers, unit-tested. ✅
- VII Secrets: no change. ✅
- IX UI: four variants, each with a blocking canvas design task (table below). ✅

## Project Structure

```text
src/
├── core/planner/
│   ├── people/sharedWrite.ts      # NEW touchedSprints(edits, sprints, base), baseConflicts(fresh, base) (+ .test.ts)
│   └── scrollToday.ts             # NEW todayLeft({today, from, pxPerWeek, labelW, viewW}) (+ .test.ts)
├── store/
│   ├── capacityWriter.ts          # write(): one fresh read per touched page, base test, writes, group
│   ├── capacityStore.ts           # hold(teamId, sprintId, page): the page as written, no request
│   ├── sharedCapacity.ts          # write() replaces preview/confirm/cancel; lock-gated via panel
│   └── plannerStore.ts            # PlannerOptions.foldedActivities / foldedPeople
├── views/plannerPanel.ts          # writeShared in isWrite; applyShared/confirmApply/cancelApply go
└── webview/
    ├── plannerProtocol.ts         # messages below; setOptions validation of the fold lists
    ├── components/
    │   ├── PeopleBoard/           # fold toggle on group and section headers; team column
    │   ├── LoadMeter/             # `fits` tone
    │   ├── CapacityHeader/        # Changes button; Apply, Discard, pendingApply go
    │   ├── SharedCapacity/        # readOnly (lock), bar write states, Copy on the days-off warning
    │   └── CapacityApplyDialog/   # DELETED, with its types in sharedBoard.ts and useSharedCapacity.ts
    └── planner/
        ├── CapacityPlanner.tsx    # folds, scroll per view, ChangeLogPanel, flush on switch/hide
        ├── capacityBoard.ts       # folded input, `fits` on By person meters, team column model
        └── useSharedCapacity.ts   # write queue (1.5 s per key), base, results; apply/discard go
```

**Structure Decision**: the decisions that can be tested without a DOM (which sprints a write touches, the base test, today's scroll position, the green rule) are pure functions; the page and the host only wire them.

**UI** (constitution VIII, IX): one canvas board per component, dark theme, 700 px (a panel); approved before the code.

| Component / screen | Path    | Reference                                                                                                                        | States                                                                                                                |
| ------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| PeopleBoard        | variant | approved PeopleBoard + Release planner team lanes (`TeamsBoard`, `LaneLabel` toggle); board "Capacity planner · teams and folds" | folded/unfolded activity and person, tall team (sticky name), capacity Off, loading, empty                            |
| LoadMeter          | variant | approved LoadMeter; `--success`; board "LoadMeter · fits"                                                                        | fits (green, 0 included), at capacity (orange), over on the total (red), no capacity (grey), past, estimated, no room |
| CapacityHeader     | variant | approved CapacityHeader + PlannerHeader's Changes button; board "Capacity header · Changes"                                      | no changes, n changes, panel open, locked                                                                             |
| SharedCapacity     | variant | approved Members capacity boards (045); board "Members capacity · live writes"                                                   | locked (read-only), writing, not saved + Retry, conflict, days-off warning with Copy                                  |
| ChangeLogPanel     | reuse   | as is (032)                                                                                                                      | as is                                                                                                                 |

## Decisions

- **Fold storage**: two lists in `PlannerOptions` (`foldedActivities`: `team|activity` keys, the board's group keys; `foldedPeople`: person keys), sent with `setOptions`, kept in workspace storage like `grouping`, at most 500 keys each; rejected `useVsCodeState` because it is lost when the panel closes.
- **Fold vs open row**: `PeopleGroupModel` gets `folded` and `onToggle`; folded groups render their header only, their lanes are not built (no drop lanes, so FR-002's drop rule is free); the corner fold-all keeps `open` (cards) only.
- **Green rule** (owner, design round): `capacityTone(model)` → `fits` | `full` | `over` | none, on the total (`planned + done`): over when total > capacity (every view, replaces 035's open-only over); By person only, `fits` when capacity > 0 and total < capacity (0 included), `full` when total = capacity; none for past, estimated, `neverOver`, capacity 0. `capacityBoard` sets `tone` on By person meters (person pieces and their team lanes); `LoadMeter` paints the count `--success` / `--warning`, the bar unchanged.
- **Team column**: `PeopleBoard` gets a `teamColumn` mode: `section` groups become a sticky cell spanning their following groups (a CSS grid row span, sticky top inside it); the column width is a new `TEAM_COL_W` in `core/planner/geometry.ts`. Where the section's `starts` (sprint name, days left, people popup) go follows the approved board; until then they keep their data in the model.
- **Scroll**: `todayLeft` centres today in the part of the scroller right of the labels; the page saves `left.board` and `left.members` in `useVsCodeState`; on first show of each the page applies `todayLeft` (board: 90 px/week from `axisDates.start`; members: `SharedCapacity`'s 80 px/week from `model.from`), afterwards the saved value. The two views share one scroller with different scales, so one saved value per view, not one for both. Today out of the range: no scroll.
- **Write queue (page)**: `useSharedCapacity` keys pending edits by `person|teamId|sprintId` (hours), `person|daysOff`, and sends join/leave at once; a key's timer restarts on each step (1.5 s); the exact-hours card flushes on Done; view switch, `pagehide`, `visibilitychange` (hidden) and a click on the lock flush everything. A key with a write in flight queues its next edit until the result. Each message carries `base`: the values the screen held for every person × sprint it touches.
- **Write (host)**: `CapacityWriter.write({request, sprints, edits, base, membership, labels})`: `touchedSprints` picks the sprints (hour keys; for days off, the sprints of the person's teams that the changed ranges cross; join/leave sprints); one `readFresh` each; `baseConflicts` drops the people whose fresh values differ from `base` (join/leave have no base: they are idempotent); `capacityDiff` and the existing PUT/PATCH paths write the rest without a second read (the 045 confirm re-read goes for this path); one group. Rejected keeping preview + confirm: one more read per page and a stored preview per edit.
- **After a write**: `capacityStore.hold()` puts the fresh page with the written entries in the cache, then `plannerStore.rebuildCapacity()` (held answers, no request); the page gets `sharedWritten` with the touched capacities and updates its base. Undo of a capacity group does the same.
- **Days-off Copy**: the warning's action sends a days-off edit with the person's merged ranges; `capacityDiff` already adds the missing parts (045/FR-011).
- **Lock**: `writeShared` joins `isWrite` (refused while locked, a use of the lock); `SharedCapacity` gets `readOnly` from `write.locked`. A timeout lock with an edit queued: its result is "not saved" (spec Edge Cases).

## Data

```ts
// core/planner/people/sharedWrite.ts
type WriteKey = string; // "person|teamId|sprintId"
interface SharedBase { [person: string]: { [sprintKey: string]: CapacityPerson } } // what the screen held
function touchedSprints(edits: SharedEdits, sprints: readonly EditSprint[], base: SharedBase): EditSprint[];
function baseConflicts(fresh: SprintPeople, base: SharedBase, sprintKey: string): string[]; // person ids

// PlannerOptions (+)
foldedActivities?: string[]; foldedPeople?: string[];
// LoadMeterModel (+)
tone?: "fits" | "full"; // By person only; over stays computed
// PeopleGroupModel (+)
folded?: boolean; onToggle?: () => void;
```

## Messages

- page → host `writeShared { seq, edits: SharedEdits, base: SharedBase }`: a write (lock-gated); replaces `applyShared`, `confirmApply`, `cancelApply`.
- host → page `sharedWritten { seq, written: WriteKey[], conflicts: { key, now: CapacityPerson }[], failed: { key, message }[], capacities: TeamSprintRead[] }`; replaces `applyPreview`, `applyProgress`, `applyResult`.
- `setOptions`: two more names, `foldedActivities` and `foldedPeople` (string lists, validated, ≤ 500).
- Gone: the `openChanges` host action of the Apply dialog (the Capacity planner opens its own panel). `showChanges` stays for the Release planner.

## Checks

1. By team, fold "Design" of Team A, restart VS Code: still folded; By person, fold Juan: only his row shows.
2. By person: a person at 8/10 d is green, 12/10 d red, 0/10 d grey, a past sprint plain.
3. By team: each team's cell spans its rows; scroll down a tall team: its name stays; the sprint info is where the board put it.
4. Open the planner in a release whose today is in month 4: today in view; Members capacity first shown: today in view; switch back and forth: each keeps its place.
5. Test org, Scrum, unlocked: wheel Juan's Development 3 → 4: one write after the pause (request log: 2 GETs, 1 PATCH, no capacity reload); Changes lists it; Undo puts 3 back.
6. Change that value in the web UI, then edit it here: not written, the bar shows the web value with the conflict mark; lock the plan: bars are read-only.

## Complexity Tracking

| Violation                                      | Why Needed                                                    | Simpler Alternative Rejected Because                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| III without a preview (045 decision 1 dropped) | Owner, 2026-12-14: Apply was forgotten and slowed small edits | Keeping Apply: the problem the owner asked to remove; guarded instead by the lock, the base test and Undo |
