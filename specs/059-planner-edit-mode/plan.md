# Implementation Plan: Planner edit mode

**Branch**: `059-planner-edit-mode` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/059-planner-edit-mode/spec.md`

## Summary

The host's lock gets three changes: it locks when the panel hides, it posts the time left each minute, and it drops a waiting dialog when it locks. The page draws edit mode without taking space: a frame overlay, a fixed-width lock button, a footer line, and the dates button in place of the Sync bar. Two small pieces are new: the locked hint, fed by the two drag hooks, and the "Moved" message, fed by a new host message.

## Technical Context

**Primary Dependencies**: nothing new. Base UI 1.10 (installed) has the toast and popover primitives.

**Storage**: none. The default of `romeo-azdo.planner.lockAfterMinutes` goes from 10 to 5.

**Performance Goals**: no Azure DevOps request (FR-015). One host message a minute, only while editing and visible. The countdown draws the footer again, not the board.

**Constraints**: the webview CSP allows only the bundled stylesheet (`src/views/shell.ts`): no library that injects a `<style>`.

**Scale/Scope**: two panels (`PlannerPanel` twice), two pages, 700 px and up.

## Constitution Check

- I, II, V, VI, VII: no process names, no new API fact; the lock stays a pure module with an injected clock. ✅
- III: fewer unwanted writes; the host still refuses every write while locked. The one exception, a capacity edit made before the panel hid (FR-008), was an explicit action made while unlocked. ✅
- IV: no request added. ✅
- VIII, IX: design approved on 2026-12-29; tokens only; the amber Button is added to the catalogue first. ✅

## Project Structure

```text
package.json                         # lockAfterMinutes: default 5, description (hidden)
src/core/planner/lock.ts             # default 5; time to the next whole minute (+ test)
src/views/plannerPanel.ts            # lock on hide, minute post, onLocked (+ test)
src/store/plannerWriter.ts           # `moved` after a move without a dialog (+ test)
src/extension.ts                     # onLocked → cancel the waiting dialog of that panel; route `moved`
src/webview/plannerProtocol.ts       # `moved`
src/webview/components/
├── Button/                          # variant `warning`
├── EditLockButton/                  # Edit plan / Done, one width
├── EditFrame/                       # new: the overlay
├── EditingLine/                     # new: the footer line, used by both footers
├── TimelineFooter/, CapacityFooter/ # a slot for the line
├── PlannerHeader/                   # rows by width, dates slot
├── SyncDates/                       # replaces SyncBar/: button + PopoverPanel; keeps SyncList
├── LockedHint/                      # new
└── Toast/                           # new: Base UI toast
src/webview/planner/
├── App.tsx, CapacityPlanner.tsx, page.css, Screens.stories.tsx
├── usePlannerDrag.ts, useCapacityDrag.ts   # onLockedDrag
└── usePlannerWrite.ts               # `moved`
docs/design-system.md, docs/guide/release-planner.md, docs/guide/settings.md
specs/032-release-planner/spec.md, specs/033-feature-moves-dates/spec.md   # rewritten in place
```

**Structure Decision**: the lock's rules stay in the host and `lock.ts`; the page only draws them. Both planners use the same components, so edit mode looks the same in both.

**UI** (reference for all: the approved board "Planners · Edit mode"):

| Component / screen                   | Path       | Reference                                    | States                                                     |
| ------------------------------------ | ---------- | -------------------------------------------- | ---------------------------------------------------------- |
| Button `warning`                     | variant    | board; baby-ui's own `warning`               | default, hover, focus, disabled                            |
| EditLockButton                       | variant    | board, panels 1 and 2                        | locked, editing                                            |
| EditFrame                            | new design | board, panels 2 and 3b                       | editing                                                    |
| EditingLine in the two footers       | new design | board, panels 2 and 3b                       | editing, progress in its place, with warnings at the right |
| PlannerHeader                        | variant    | board, panels 1 and 2                        | two rows, one row, long release name, error                |
| CapacityHeader                       | variant    | board, panels 3 and 3b                       | locked, editing                                            |
| SyncDates                            | variant    | board, panel 2b; today's SyncBar for writing | list, writing, cancelled, one item, none                   |
| LockedHint                           | new design | board, panel 4                               | open, near an edge                                         |
| Toast                                | new design | board, panel 5                               | with Undo                                                  |
| Release planner and Capacity planner | variant    | board                                        | locked, editing                                            |

## Decisions

- **Lock on hide, with a door for the waiting edit** (FR-008): on hide the panel locks at once. If it was unlocked, it still accepts `writeShared` for 2 s, because the page sends its waiting capacity edits as it is destroyed and the order of the two events is not guaranteed. Rejected: locking after a delay, because a quick return would find the plan unlocked.
- **Countdown from the host** (FR-005): the panel posts `lockState` after each use and at each change of the whole minute. Rejected: a clock in the page, a second source of the same fact.
- **Every write message is a use** (FR-009): `receive` restarts the idle time for all of `isWrite`, not for today's shorter list, which leaves out the dialog's answer, sync and undo.
- **Locking cancels a waiting dialog** (FR-010): a new `onLocked` of the panel calls the writer's `cancel` when that panel asked for the dialog. Today the writer stays busy after its page is gone, so it would refuse the next move. The page also resets its sync dialog, or it would open again on the next unlock.
- **Frame** (FR-002): an absolute element over `.pl-screen` with `pointer-events: none`, under popovers and dialogs. Rejected: a border or `outline` on the screen (the first moves the board, the second cannot have a thicker top).
- **Transition** (FR-017): CSS only, `transform` and `opacity` with the kit's duration and ease tokens, no layout property. The frame and the line stay mounted while they leave, hidden from screen readers.
- **Rows by container width** (FR-006): a container query on the header, no `flex-wrap`. The DOM order is title, view tools, Capacity planner and Changes, dates and lock, in both layouts, so the focus order matches what is seen. The width where one row fits is measured with every button shown and a long release name.
- **Lock button width** (FR-003): the slot has the width of the longer label, so the mode never moves its neighbours.
- **Locked drag** (FR-011): both hooks return early today when not enabled, and `App.tsx` does not even pass the handler while locked. It is passed always; when the reason is the lock, the hook follows the pointer up to the drag threshold, then calls `onLockedDrag(point)` and swallows the click. A dialog or a write that runs keeps today's silent refusal. The hint is the kit's Popover on a point, as LinkCard does.
- **Lock during a drag**: the drop checks the lock again and shows the hint.
- **Toast on Base UI** (FR-013): baby-ui's toast (and shadcn's) is a wrapper of `sonner`, which adds a dependency and, as far as we know, injects its styles at runtime, which the CSP blocks. Base UI's toast primitive has the timer, the pause on hover and focus and the live region, and no styles of its own. Look: the Popover surface. One message at a time.
- **`moved` comes from the writer**: only it knows that a move skipped the dialog and which group it recorded. It is sent after a complete write, to the panel that asked.
- **Release footer**: it stops showing the timeline's asleep text, which the planner has no use for (the approved footer has only the release line).

## Messages

- Host → page: `moved { group, id, sprint }`, new. `lockState` is unchanged, sent more often.
- Panel dependency (host only): `onLocked()`.
- Setting: `romeo-azdo.planner.lockAfterMinutes`, default 5.

## Checks

1. Both planners, 700 and 1400 px: the first lane's position is the same locked and editing (browser test, then by eye).
2. Editing: the footer's minutes go down each minute and go back up after a move. With `lockAfterMinutes` at 1, it locks by itself.
3. Members capacity: wheel a bar and, with the pointer still on it, switch tab with the keyboard. Back: locked, the value written, Changes lists it.
4. Drop a card that opens the dialog, switch tab, come back: locked, nothing written; unlock and move another card: it works.
5. Locked: drag an item, a Feature, and a card in the Capacity planner: the hint, no write; "Edit plan" unlocks.
6. Date fields set: the button counts, Sync dates writes, Cancel stops. Move a not-started item without Tasks and with no date work: message, Undo.
