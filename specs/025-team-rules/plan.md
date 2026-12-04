# Implementation Plan: Team rules (opt-in)

**Branch**: `main` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary

Port OLD's team rules (OLD = `vscode-azdo-workitems`): work item alerts on the sidebar cards, the Work tab banner with Show only these, the badge count and a "N to fix" status bar item; PR warnings and cautions on 020's cards; fixes in the right-click menu; build notes made generic as required changes; the old guided branch and PR naming as templates with pick lists (US5). Every rule off by default (FR-001), except the branch-policy reviewer check (FR-013). Decisions sit in a new `src/core/rules/` with OLD's tests, adapted to categories (FR-002); the stores only add the reads a rule that is on needs (FR-008, FR-009).

## Technical Context

Only what this feature adds to docs/architecture.md:

- **Dependencies**: none new. Path globs of story 4 by a small matcher in `core/rules/requiredChanges.ts` (`*` within a folder, `**` across), no library.
- **Storage**: memory: duplicate originals by id + revision, area owners and their sprints (team metadata freshness of 006), required-changes answers by PR head commit (failure retried after 10 min). Disk cache (006/FR-005): the changes of a head commit (cannot change).
- **Performance Goals** (FR-008, FR-009, SC-001): every rule off → 0 extra requests, FR-013 included when 020's evaluations carry the settings (expected: `next.ts` already reads `configuration.settings.minimumApproverCount`). `duplicates`: 1 batch read per refresh, only for ids not cached at their revision. `notInSprintPlan`: 1 team field values read per team owning an area of a checked item + its iterations, as team metadata. Required changes: 1 iteration changes read per new head commit of an active published PR, plus 1 repository read once per repository and pattern (does any file match `paths`). Labels: on the PR list answer if T1 shows they are there; else 1 labels read per PR per head commit.
- **US5 cost**: none at rest. Creating a PR with `pullRequests.describeCommits` on (off by default) reads the branch's commits not in the target once (T014 verifies the call, else local `git log target..branch` when the repository is open).
- **Scale**: up to 200 sidebar items, 30 active PRs, a few required-changes entries.

## Constitution Check

- I: no type, state, field, tag or label name in code: categories (FR-002), every name from settings (`requiredFields`, `tagGroups`, `requiredChanges`, `titlePattern`); the PR-task title default `PR|Pull Request` is a setting default, not code logic. Opt-in, off by default (FR-001).
- II: a rule whose input is unread (tasks, links, duplicate originals, area owners, linked work items, changes, labels, policies) returns nothing (edge cases, scenario 2.4); unknown names in settings are ignored.
- III: fixes and "Add label" ask first and say what they write; the state change uses 017's revision test; no background write.
- IV: cost above; reads gated on the rule's setting; changes cached by commit.
- V: FR-010: T1 verifies labels in the PR list and adding one, the iteration changes base-to-head, the evaluation settings, the linking policy's item kind, and the repository path check; records API-PR-11 to 14 before any code.
- I (US5): no branch word, module or feature in code: templates, lists, type names and value maps are settings, all empty by default (007's behaviour unchanged).
- III (US5): saving a new list value writes only the workspace settings, a local file the user sees; no server write besides 007's and 020's create flows.
- VI: alerts, fixes, PR warnings, policy reviewer check, cautions, required changes, badge count and status bar order pure in `src/core/rules/`, OLD tests ported on recorded data of the four projects.
- IX UI: faithful ports, no canvas round (FR-011); tokens only; the status bar item and the badge are native (FR-012).

**Gate**: passes.

## Project Structure

```text
src/core/rules/                    # new, each with *.test.ts ported from OLD
  settings.ts        # read + validate romeo-azdo.rules.* (invalid regex → off, logged once)
  alerts.ts          # OLD rules/alerts.ts by category (FR-002, FR-003): Alert[] per item
  tagGroups.ts       # FR-003 tag groups (replaces OLD stretch rule)
  alertFixes.ts      # OLD alertFixes + one fix per open task (GAP-30)
  prWarnings.ts      # OLD ruleWarnings + autoCompleteWarnings (FR-006), reviewer wording (REVIEW-CARD-2)
  policyReviewers.ts # FR-013 + the "one message, larger shortfall" merge with minRequiredReviewers
  cautions.ts        # OLD pullRequestCautions + sizeCaution (MYPR-CAUTION-1, 2)
  requiredChanges.ts # OLD buildNotes generic: glob, skip label, decision (story 4)
  alertCount.ts      # banner counts (shown / hidden by filters), badge lines
src/core/branches/name.ts          # US5: list placeholders, typeNames, parse a branch with its template (FR-014..016)
src/core/pullRequests/create.ts    # US5: title template, {ids}/{text}, values from the branch, valueMaps, description from commits
src/core/naming/                   # new: fill.ts (template → questions → name), pattern.ts (live check, FR-017); tests from OLD naming.test.ts
src/vscode/branchActions.ts, pullRequestActions.ts, branchUi.ts # US5: pick list + "New <name>…", warning under the input box
src/core/statusBar/order.ts        # + rulesToFix (STATUSBAR-ORDER-1: right of myPullRequests)
src/core/sidebar/filters.ts        # alwaysShowAlerts, "only alerts" filter (Show only these)
src/core/cards/workItemCard.ts, models.ts   # alerts[] on the card model
src/core/cards/pullRequestCard.ts, models.ts # warnings[], cautions, reviewerNote; status "ready" off when a blocking warning
src/core/track/                    # PR station lit by a rule warning (018)
src/core/details/beforeCompletion.ts # alerts first (OLD rules/beforeCompletion.ts)
src/core/menu/catalog.ts           # "Fix a broken team rule…" on work items
src/azdo/endpoints/pullRequests.ts # + prLabels / addPrLabel (API-PR-11), changes base..head (API-PR-12)
src/azdo/endpoints/git.ts          # + pathExists(repo, glob prefix) (API-PR-14)
src/azdo/endpoints/wit.ts, work.ts # reuse batch read and teamfieldvalues (API-TEAM-6)
src/store/rulesStore.ts            # new: duplicate originals, area owners, changes/labels caches; recompute on settings change
src/store/sidebarStore.ts, pullRequestStore.ts # feed rulesStore, attach alerts / warnings
src/vscode/rulesStatusBar.ts       # "N to fix" item; click → Work tab, Show only these
src/vscode/activityBadge.ts        # + source "rules" (024 FR-013 tooltip line)
src/commands/rules.ts              # fixRule (quick pick of fixes), addSkipLabel
src/webview/protocol.ts            # banner + showOnlyAlerts messages
src/webview/components/WorkItemCard, Banner, PullRequestCard, BeforeCompletion # alert lines, banner, warnings, cautions, note
src/webview/myWork/WorkTab.tsx, PrsTab.tsx # banner on top of the Work tab; PR card props
src/extension.ts, package.json     # wiring, settings (resource scope), command, menu
```

**Structure Decision**: one `core/rules` folder for every team rule, so the opt-in convention code is in one place and the rest of `core` stays convention-free (I); stores only gather inputs, as 019b and 020 do.

**UI**:

| Component / screen                      | Path | Reference                                              | States                                            |
| --------------------------------------- | ---- | ------------------------------------------------------ | ------------------------------------------------- |
| WorkItemCard alert lines                | port | OLD card alert lines (ALERT-SHOW-1)                    | one, three alerts; compact count with tooltip     |
| Alerts banner (Banner)                  | port | OLD `Banners.tsx`                                      | count, hidden by filters, Show only these on      |
| PullRequestCard warnings, cautions      | port | OLD `myPullRequestWarnings`, `myPullRequests` cautions | error, warning, Add label action, age, size, both |
| PullRequestCard reviewer note           | port | OLD `reviewCard.ts` (REVIEW-CARD-2)                    | one rule, several                                 |
| BeforeCompletion alert rows             | port | OLD `rules/beforeCompletion.ts`                        | alerts first, none                                |
| "N to fix" status bar item, badge count | port | OLD "work items to fix" item, `statusBarOrder.ts`      | hidden at 0                                       |

## Decisions

- **Alert inputs**: `alerts.ts` takes one `AlertInput` per checked item, built by the sidebar store from what 019/019b hold (children, their states and categories, branch and PR links, PR statuses); each optional part absent means "not read", and the rules using it are silent (II).
- **PR task** (FR-003): the child task linked to the PR; else, once per PR, the first unlinked open child task whose title matches `titlePattern` (case ignored). Expected states: InProgress while the PR is active, Completed once completed; abandoned PRs skipped.
- **Duplicates**: reuse the card's `duplicateItems` links; the other side's iteration from the batch read (`System.IterationPath`, `System.Rev`), cached by id + revision.
- **Not in sprint plan**: owner teams of the item's area from each team's `teamfieldvalues` (API-TEAM-6, `includeChildren`); alert only when every owner team was read and none has the item's iteration among its sprints; area with no owner → silent.
- **Show only these** (ALERT-SHOW-2..4): a webview-only filter flag; the banner counts items with alerts shown and hidden by the other filters; `alwaysShowAlerts` lets an item with alerts pass the other filters.
- **Ready to merge**: any rule warning of the user's PR (error or warning, as OLD `isReadyToMerge` and US2) keeps `prStatus` from "ready"; cautions never do (MYPR-CAUTION). Track's PR station uses the same flag.
- **Policy reviewers (FR-013)**: from 020's evaluations (`configuration.settings`, highest `minimumApproverCount` among enabled blocking ones); silent when the evaluations are unread or a reviewer `isContainer`. If T1 shows settings missing on evaluations, one `policy/configurations` read per repository as metadata.
- **Required changes**: changes from base to head of the PR (T1 picks the call: iteration `$compareTo=0` on the last iteration, API-PR-5); match on `item.path` without the leading `/`; the repository check (a file matches) once per repository + pattern, as metadata. Add label: `POST …/pullRequests/{id}/labels { name }` after a confirmation.
- **Fixes**: `commands/rules.ts` shows a quick pick of `alertFixes` and runs 017's flows (change state, add task, link branch, link PR, open item); nothing for rules without a fix.
- **Settings change**: `onDidChangeConfiguration("romeo-azdo.rules")` recomputes from held data and starts any newly needed read; turning a rule off drops its reads (SC-003).
- **Name templates (US5)**: `core/naming/fill.ts` splits a template into steps: known placeholders filled, then one `list` step per other `{name}` (its `naming.lists` entry, empty → `text` step), then `{text}`; the flow asks them in template order and shows the template as the box title. Branch values slugged as 007's `{title}`; PR values as typed. Pure, the questions injected (as 007's `BranchUi`).
- **From the branch (FR-016)**: the branch template becomes a regex (`{id}` → `\d+`, others → `[^/]+?`, the rest escaped); a match gives the values; `valueMaps[name].values[value of from]` preselects. No match → nothing preselected.
- **New list value**: `config.update("naming.lists", {...lists, [name]: [...list, value]}, Workspace)` (Global with no folder); the step continues with the value.
- **Live check (FR-017)**: `validateInput` returns `{ message, severity: Warning }` (`InputBoxValidationSeverity`), so Enter still accepts; git's ref rules (007) stay an error.
- **Badge and status bar**: `activityBadge.set("rules", n, ["N work items to fix"])`; `STATUS_BAR_PRIORITY.rulesToFix = 86`.

## Data

```ts
// src/core/naming/fill.ts
type NameStep =
  | { kind: "list"; name: string; values: string[]; preselected?: string }
  | { kind: "text"; name: string };
// settings: naming.lists Record<string, string[]>; naming.valueMaps Record<string, { from: string; values: Record<string, string> }>;
// branches.typeNames Record<string, string>; pullRequests.titleTemplate string; rules.branches.namePattern string
// src/core/rules/alerts.ts
type RuleId =
  | "tasksOpenWhenFinished"
  | "taskBranchNotLinked"
  | "taskPullRequestNotLinked"
  | "pullRequestTask"
  | "noTasksWhenStarted"
  | "duplicates"
  | "notInSprintPlan"
  | "requiredFields"
  | "tagGroups";
interface Alert {
  rule: RuleId;
  message: string;
  fix?: { branch?: string; prId?: number; itemId?: number; taskIds?: number[] };
}
// src/core/rules/prWarnings.ts
interface PrWarning {
  text: string;
  severity: "error" | "warning";
  concern: "pr" | "merge";
  action?: { addLabel: string };
}
interface Caution {
  kind: "age" | "size";
  text: string;
}
// settings (FR-003, FR-006, story 4)
interface RequiredFieldsRule {
  types: string[];
  states: string[];
  fields: string[];
}
interface TagGroup {
  name: string;
  tags: string[];
  titleText?: string;
}
interface RequiredChange {
  name: string;
  paths: string;
  skipLabel: string;
}
```

## Messages

- Host → sidebar: cards carry `alerts` / `warnings` / `cautions` / `reviewerNote`; `alertsBanner { shown, hidden }`.
- Sidebar → host: `showOnlyAlerts { on }`, `addSkipLabel { prKey, label }`.
- Commands: `romeo-azdo.fixTeamRule` (work item menu), `romeo-azdo.showWorkToFix` (status bar click).
- Settings (resource scope): `rules.*` of FR-003, FR-004, FR-006, `rules.pullRequestTask.titlePattern`, `rules.pullRequests.requiredChanges`; US5: `naming.lists`, `naming.valueMaps`, `branches.typeNames`, `pullRequests.titleTemplate`, `rules.branches.namePattern`, and `branches.nameTemplate` moved to resource scope.

## Checks

1. Agile: `rules.tasksOpenWhenFinished` on, Resolved requirement with an open task: red line, banner 1, badge 1, "1 to fix"; off: all gone, no reload.
2. Scrum, Basic, CMMI: each work item rule on a crafted item, silent on tasks.
3. `minRequiredReviewers` 2, PR with one required reviewer: warning, not Ready to merge; reviewer sees the note. Policy of 2 approvals alone: the policy message.
4. Fix on "branch not linked": confirmation, link written, alert gone next refresh.
5. `requiredChanges` on `CHANGELOG.md`: PR warns; Add label clears it; a push touching the file clears it.
6. Request log, every rule off: no new request but FR-013's (SC-001).
7. US5's Independent Test (spec) on Agile; with no naming setting, branch and PR names as before; a mismatching name warns and is created.

**Live results (2026-12-04, T016)**, test org, real Gateway, stores and rule modules, `vscode` stubbed, UI injected, request log by path and feature:

1. Agile `tasksOpenWhenFinished` on a Closed story with an open task: red line, banner 1, badge 1, "1 to fix"; off: all gone, 0 requests, no reload. Agile's Resolved is InProgress, so test with Closed. Gap fixed: an item with no links came without `relations`, read as unread, so `noTasksWhenStarted` never fired; `myWorkStore` now holds `[]` (test added).
2. Scrum, Basic, CMMI: every work item rule fired on a crafted item (`notInSprintPlan` on Scrum, Team B without Sprint 3, restored); 0 alerts on tasks.
3. `minRequiredReviewers` 2: "Add 1 more required reviewer (team rule: at least 2)", status "Fix the warnings", reviewer note on PR 46. Policy of 2 alone: the policy message; rule 1: the policy message wins. Settings change: 0 requests.
4. Fix "branch not linked": quick pick, confirmation, 1 PATCH, alert gone at the refresh.
5. `requiredChanges` CHANGELOG.md: warning; Add label (1 POST) clears it; a push touching the file clears it at the next list read. Gap fixed: the repository read ran once per PR (14x), now once per repository and pattern (`rulesStore`, test added).
6. Every rule off: 0 requests of the "team rules" feature; the other paths come from 004, 007 and 020; FR-013 reads nothing extra.
7. US5 on Agile (Bug): no setting: names as before, no question, 0 commit reads. The Independent Test gives `bugfix/web-admin/<id>-<title>` and a preselected feature; a mismatching name and title warn and are created; `describeCommits` on: 1 commit read, the subjects as description; off: 0.

Notes: the PR title box value ends at "Administration:" (no space); "at least 1 approvals" (spec wording). Left for the owner in VS Code: cards, banner, status bar and badge drawing, quick picks, input boxes, Show only these.
