# Implementation Plan: Snooze team rule alerts

**Branch**: `054-snooze-rule-alerts` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

## Summary

A per-user list of snoozes (project, item or PR id, rule, subject, end) kept in `globalState`. The sidebar view model and the PR store split each item's alerts and each PR's warnings into active and snoozed with one pure function; only the active ones reach the counts (banner, badge, status bar, Show only these, track station), the snoozed ones reach the cards as a chip and Before completion as muted rows. "Ready to merge" keeps using every warning. Two right-click entries and one command write and end snoozes; a timer to the soonest end draws again when one ends. No request.

## Technical Context

Only what this feature changes in docs/architecture.md:

- **Dependencies**: none new.
- **Storage**: `context.globalState`, key `romeo-azdo.snoozes` (FR-008): a small array, ended entries removed on each read and write. Not registered for Settings Sync (spec, Assumptions).
- **Performance Goals**: 0 requests (FR-010). Working days come from the sidebar list already held (`workingDaysOf(list.data.groups)` in `core/sidebar/viewModel.ts`, `WEEKDAYS` when absent).
- **Scale**: tens of snoozes at most; a linear scan per render is enough.

## Constitution Check

- I: rules are named by 025's rule ids; no type, state or field name added.
- II: a snooze only removes; an alert that is not computed (input unread) is not shown either way.
- III: nothing is written to Azure DevOps or settings.
- IV: no request, no background read; the end timer only draws again from held data.
- V: no API fact used.
- VI: `core/rules/snooze.ts` is pure, tested with fixed clocks (SC-004).
- VII: snoozes hold ids and rule names only.
- IX UI: the chip and the muted row are variants of approved components with a blocking design task (UI table).

**Gate**: passes.

## Project Structure

```text
src/core/rules/
  snooze.ts            # new, pure: Snooze type, snoozeKey, splitSnoozed, endOf(duration, now, workingDays), prune, untilText
  snooze.test.ts       # durations across a weekend, custom working days, DST (TZ fixed in the test), split, prune
  alerts.ts            # Alert + `subject?` (FR-002): tagGroups → group name; duplicates → other id; requiredFields → field; task rules → task id; pullRequestTask → PR id
  prWarnings.ts        # PrWarning + `rule` and `subject?`; reviewerNote returns { rule, subject?, text }[] instead of string[]
  alertCount.ts        # toFixTooltipLines/badge take active alerts only; + snoozed count line ("M snoozed")
src/core/sidebar/viewModel.ts   # input `snoozes` + `now`; split per card; card `snoozed`; toFix/banner from active; banner `snoozed`
src/core/menu/                  # flags `canSnooze`, `hasSnoozed` on items and PRs; catalog entries (Messages)
src/store/snoozeStore.ts        # new: globalState-backed list, onDidChange, add/remove/list, soonest-end timer
src/store/pullRequestStore.ts   # split warnings and reviewer note lines; `notReady` from the unsplit list
src/commands/snooze.ts          # new: snoozeAlert, unsnoozeAlerts, showSnoozed (quick picks, input box)
src/vscode/rulesStatusBar.ts    # tooltip adds "M snoozed"
src/webview/protocol.ts         # card/PR card `snoozed?: { message: string; until: string }[]`; banner `snoozed?: number`
src/webview/components/
  WorkItemCard/, PullRequestCard/   # render the snoozed chip (+ stories)
  BeforeCompletion/                 # muted snoozed rows (+ story)
  Banner/ (alerts banner use)       # "· M snoozed" part (+ story)
src/extension.ts                # wiring: SnoozeStore, commands, render on change, menu flags
package.json                    # commands, webview/context menu entries, command palette entry
specs/025-team-rules/spec.md    # edited in place in the implement commit: FR-004, FR-005 (counts exclude snoozed), US1 note
docs/guide/team-rules.md        # "Snooze an alert" section
```

**Structure Decision**: the decision sits next to the other rule modules (`core/rules`), and the split happens where the counts are built today (view model, PR store), so every count downstream follows without its own check.

**UI** (paths in docs/design-system.md):

| Component / screen                                  | Path    | Reference                                | States                                                         |
| --------------------------------------------------- | ------- | ---------------------------------------- | -------------------------------------------------------------- |
| Snoozed chip on WorkItemCard (comfortable, compact) | variant | ZzBadge / Badge, canvas board to approve | one snoozed, several, all snoozed, with active alerts, tooltip |
| Snoozed chip on PullRequestCard (mine, review)      | variant | same chip                                | warning snoozed, reviewer line snoozed, not ready              |
| BeforeCompletion snoozed row                        | variant | BeforeCompletion alert row, board        | muted with "snoozed until …", after active rows                |
| Alerts Banner "· M snoozed"                         | variant | Banner (025)                             | with hidden by filters, only snoozed (no banner)               |
| Quick picks, input box, status bar tooltip          | native  | 025's Fix pick                           | empty list message                                             |

## Decisions

- Key: `project|kind|id|rule|subject` (kind `wi` or `pr`), subject optional (FR-002). The subject is added to `Alert` and `PrWarning` as data; messages stay as they are. Rejected keying by message: numbers in it change.
- `tasksOpenWhenFinished` has one alert per item listing its tasks: no subject, so a new open task keeps it snoozed (the rule is the same). Other task rules use the task id.
- Reviewer note: one entry per line, each with its rule (spec US2 scenario 2); `requiredChanges` lines use the entry `name` as subject; FR-013's message rule id `branchPolicyReviewers`.
- Durations (FR-003): `endOf` works in local time with `Date` set to 00:00 of the target day; "next working day" is the first day after today in `workingDays`; "next week" the first working day on or after next Monday (ISO week). Custom: `^\d+\s*[hd]$`, 1 h to 30 d, validated in the input box.
- Split: `splitSnoozed(alerts, keyOf, snoozes, now) → { active, snoozed: { alert, end }[] }`. The view model gets `now` already; the PR store gets the store's list and a clock.
- Ready to merge: `notReady` stays computed on the unsplit warnings; the station (018) and the warning list use the active ones. 052's ready-to-merge notification reads `notReady`, so it is unchanged.
- Ending: `SnoozeStore` sets one `setTimeout` to the soonest end (re-armed on change, cleared on dispose); when it fires it prunes and fires `onDidChange`, and the host renders from held data. Every render prunes too, which covers sleep and clock changes (spec edge cases). Rejected a 1-minute interval: wakes for nothing.
- Windows: `globalState` is read at each render, so another window's snooze shows at its next render (spec edge case); no cross-window event.
- Menus: new flags computed in `core/menu/viewFlags.ts` like `hasFix`, from the host's held alerts (`sidebar.alertsOf`) and PR facts. Entries group `5_edit` after Fix (`@4`, Fill moves to `@5`), only in the views where Fix shows (myWork, details) plus PR cards of myWork.
- Snooze pick: one item per active alert (its message), then "All N alerts" when N > 1; then the duration pick with each option's end as description (`untilText`: "until 15:30" today, "until Thu 18 Dec" otherwise, locale of VS Code).
- `alertOwner: assignee` (025/FR-018) already filters the alerts before the split, so the pick only lists those.

## Data

```ts
// core/rules/snooze.ts
interface Snooze {
  project: string;
  kind: "wi" | "pr";
  id: number;
  rule: string;
  subject?: string;
  end: number; // epoch ms
}
type Duration = "1h" | "4h" | "tomorrow" | "nextWeek" | { hours: number };
interface Split<T> {
  active: T[];
  snoozed: { item: T; end: number }[];
}
// alerts.ts: Alert + subject?: string
// prWarnings.ts: PrWarning + rule: PrRuleId; subject?: string
//   PrRuleResult.reviewerNote: { rule: PrRuleId; subject?: string; text: string }[]
```

## Messages

- Commands: `romeo-azdo.snoozeAlert` ("Snooze a team rule alert…" / "…warning…" by target kind), `romeo-azdo.unsnoozeAlerts` ("Unsnooze team rule alerts"), `romeo-azdo.showSnoozed` ("Romeo: Show snoozed alerts", palette).
- Webview → host: none new; the menus come through the existing right-click context (017).
- Host → webview: card and PR card `snoozed?`, alerts banner `snoozed?` (protocol above).

## Checks

1. `rules.noTasksWhenStarted` on, a started requirement with no tasks: snooze 1 hour; line, banner, badge and status bar go, chip "1 snoozed" with the end in its tooltip.
2. Same item: Unsnooze team rule alerts; everything is back at once.
3. Custom: "0h", "31d" and "abc" are refused, "2h" is accepted; after 2 h (or with the clock moved) the alert returns without a refresh.
4. `minRequiredReviewers` 2 on a PR with one required reviewer: snooze the warning; station off, still not Ready to merge, no ready notification.
5. Show snoozed alerts with two snoozes on two items: both listed, soonest first; picking one ends it.
6. Request log: no request from snoozing, unsnoozing or an end.
