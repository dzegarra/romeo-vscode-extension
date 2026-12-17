# Feature Specification: Team rules (opt-in)

**Feature Branch**: `main`

**Created**: 2026-12-04

**Status**: Draft

**Input**: "025": migration spec 025 (specs/README.md), port first. Needs 017 (menus), 018 (cards), 019 (Work tab, Banners), 019b, 020 (PR cards), 021 (files changed), 024 (activity bar badge). Owner's answers (2026-12-04): the alert count also goes to the activity bar badge and a status bar item, as in the old project; the stretch-tag rule comes back generic, as tag groups, its title text anywhere in the title (not only a prefix); a reviewer check from the branch policy, on by default, besides the opt-in `minRequiredReviewers` (teams that ask for required reviewers so big PRs get reviewed); build notes become generic required changes; the merge-strategy rule is dropped.

## Old files (port source)

Old project `vscode-azdo-workitems`, README "Alerts", settings "Team Rules"; rules ALERT-\*, ALERT-GATE-\*, ALERT-SHOW-\*, ALERT-FIX-\*, PR-WARN-3..9, MYPR-CAUTION-1..2, REVIEW-CARD-1..2, SUMMARY-6, STATUSBAR-ORDER-1 (the behaviour this spec keeps unless listed below):

- `src/rules/alerts.ts`, `alertFixes.ts`, `beforeCompletion.ts` (alerts first in the checklist); `src/store/storeAlerts.ts`.
- `src/pullRequests/myPullRequestWarnings.ts` (`ruleWarnings`, `autoCompleteWarnings`, the warnings' share in `isReadyToMerge`), `myPullRequests.ts` (`pullRequestCautions`), `reviewCard.ts` (`sizeCaution`, the reviewer notes).
- `src/ci/buildNotes.ts`, `buildNotesChecker.ts`, `src/commands/addBuildNotesSkipTag.ts`.
- `src/views/sidebar/webview/components/Banners.tsx` (the alerts banner, Show only these), the "work items to fix" status bar item and `statusBarOrder.ts`.
- `src/rules/naming.ts` (slug, type mapping, branch parsing, PR title and description), `src/commands/createBranch.ts` (module picker), `createPullRequest.ts` (feature picker, description), `src/shared/catalog.ts` (pick list with a new value, saved): US5.
- Tests to port: the `.test.ts(x)` beside each file above.

Not brought over: the `stretch-*` tags and the "[Stretched]" prefix as built-in values (ALERT-13 becomes `tagGroups`, FR-003); "Integrated in Build" (ALERT-11, the fill and clear fixes, `integrationBuild.ts`: one process's field; its empty-field half is a `requiredFields` entry, owner 2026-12-04); the hard-coded branch and PR title formats of `naming.ts` (templates and lists in settings instead, US5); the Summary view (024/FR-013's native view carries the badge); the feedback and retarget warnings (PR-WARN-1, 2, 10: already in 020, not team rules); the merge-strategy rule (PR-WARN-11: the "Require a merge strategy" policy already refuses a forbidden type, API-PR-10).

## Clarifications

### Session 2026-12-04

- Q: Where does the branch and PR name assistance of the old project go? → A: A fifth story of 025 (US5), next to `titlePattern`.
- Q: How do the old module and feature pickers come back without one team's convention? → A: Templates (007's branch template, a new PR title template) whose extra `{name}` placeholders come from list settings, picked in a quick pick that also takes a new value.
- Q: Is a new value typed in a pick list saved? → A: Yes, added to the list in the workspace settings (user settings with no folder open), no prompt.
- Q: Which old extras come back? → A: All four: `{type}` mapping, PR placeholders filled from the branch name, PR description from the commits, a live pattern check.
- Q: What does a name that misses its pattern do at creation? → A: A warning under the input box; the name is still accepted.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Work item alerts (Priority: P1)

With one or more work item rules on (FR-003), each requirement-level or bug-level item of the sidebar that breaks one shows one red line per alert in its card (ALERT-SHOW-1; tasks unfold by themselves for task alerts), and its Details panel's Before completion (012) lists the alerts first. The Work tab's banner counts them ("2 work items need attention (1 hidden by filters)") with **Show only these** (ALERT-SHOW-2..4). The activity bar badge adds one per item with alerts and a status bar item "N to fix" shows the count with the sidebar closed; a click opens the Work tab with Show only these on. Snoozed alerts (054/FR-004) count nowhere.

**Why this priority**: teams that agreed on these conventions lost them in the migration (docs/migration-inventory.md, "Alerts banner": missing).

**Independent Test**: on the test org, turn on `rules.tasksOpenWhenFinished`; move a requirement to a Resolved or Completed state with an open task: its card shows the red line, the banner says 1, the badge and the status bar item show 1. Turn the setting off: all of it goes away without a reload.

**Acceptance Scenarios**:

1. **Given** every rule off (the default), **Then** no alert, banner, badge count or status bar item, and none of the reads only the rules need (FR-012).
2. **Given** a duplicate and its original in different iterations, **Then** both cards get the alert, each naming the other's iteration.
3. **Given** the four test projects, **Then** each rule fires on its requirement and bug levels with their own type and state names, and never on tasks.

---

### User Story 2 - Pull request team rules (Priority: P1)

With PR rules on (FR-006, FR-013), the user's active published PRs that break one show the old warnings on their card (020), light the PR station of the track (018) and are not "Ready to merge"; auto-complete mistakes show while auto-complete is set. A published PR of the user open too long highlights its age, and any active PR card (the user's, one to review, an active reviewed one) changing too many files highlights its file count (021), the rule in the tooltip, without blocking it (MYPR-CAUTION-1, 2). On a PR the user reviews, the same rules show as one note worded for a reviewer, with no fix (REVIEW-CARD-2).

**Why this priority**: the second half of the old team rules; the PR cards already have every input but the build notes.

**Independent Test**: set `rules.pullRequests.minRequiredReviewers` to 2 and publish a PR with one required reviewer: "Add 1 more required reviewer (team rule: at least 2)" on its card, not Ready to merge; a reviewer of it sees "1 required reviewer missing".

**Acceptance Scenarios**:

1. **Given** a draft or a completed PR, **Then** no rule warning (cautions included).
2. **Given** a blocking minimum-reviewers policy of 2 approvals and a PR with the author and one other reviewer (`creatorVoteCounts` off), **Then** "Add 1 more reviewer (branch policy: at least 2 approvals)", with no setting on; with a group among the reviewers, or no blocking policy, nothing.
3. **Given** the policy asks for 2 approvals and `minRequiredReviewers` is 2, **Then** a PR short of both shows one message, the one asking for more.
4. **Given** a PR's linked work items not read yet, **Then** the linked-work-item and auto-complete rules say nothing until they are.

---

### User Story 3 - Fix a broken rule (Priority: P2)

**Fix a broken team rule…** in a work item's right-click menu (017; cards have no buttons, MENU-10) lists one fix per alert that has one (ALERT-FIX-1, 3, 5, 6 and the create-task fix; 2 and 7 are out with ALERT-11, Fill comes back in 029): link a task's branch or PR to the item, open the other side of a duplicate or the task a sprint plan alert names, change the state of the one task the alert names, create a task under the item. With several open tasks (tasks open when finished), one "Change the state of #id" per task (the old code offered none, GAP-30). The fixes reuse 017's flows (change state, add task, link branch, link PR). Alerts with no fix (no PR task, required fields, the item's own sprint plan, tag groups) offer nothing. Each asks first and says what it writes (constitution III).

**Independent Test**: link a branch to a task only; the "branch not linked" alert's fix links it to the parent after the confirmation, and the alert goes away on the next refresh.

---

### User Story 4 - Required changes (Priority: P3)

The old build notes rule (PR-WARN-9, BUILDNOTES-\*) made generic, as a changelog check: `rules.pullRequests.requiredChanges` is a list of `{ name, paths, skipLabel }` (empty is off; `paths` a glob from the repository root, `*` not crossing folders). An active published PR that changes no file matching `paths` and has no `skipLabel` label warns "No <name> change (<paths>) nor the label "<skipLabel>""; the user's own PR offers **Add label <skipLabel>** (asks first, then adds it). Checked only in a repository with at least one file matching `paths` (the old "folder exists"). Example: `{ "name": "build notes", "paths": "build-notes/*-notes.md", "skipLabel": "no-build-notes" }`.

**Independent Test**: on the test org, with a `CHANGELOG.md` entry set, a PR that does not touch it warns; adding the label clears it on the next refresh; a push changing the file clears it too.

---

### User Story 5 - Name assistance for branches and PRs (Priority: P2)

The old guided naming (FLOW-BRANCH-4, 8, `naming.ts`) made generic (FR-014..FR-017). **Create branch** (007) and **Create pull request** (020) fill their template: known placeholders by themselves, then one quick pick per list placeholder (its list setting, plus "New <name>…"), then the free text; the input box shows the template as its title and the name built so far as its value. With `pullRequests.describeCommits` on (off by default), the new PR's description lists the branch's commit subjects. A name that misses its pattern shows a warning under the box and is still accepted.

**Independent Test**: set `branches.nameTemplate` to `{type}/{module}/{id}-{title}`, `naming.lists` to `{ "module": ["web-admin"], "feature": ["Web Administration"] }`, `naming.valueMaps` to `{ "feature": { "from": "module", "values": { "web-admin": "Web Administration" } } }` and `pullRequests.titleTemplate` to `[{ids}] {feature}: {text}`. Create a branch for Bug #12 "Pay with a saved card" with `{ "Bug": "bugfix" }` in `branches.typeNames`: picking `web-admin` proposes `bugfix/web-admin/12-pay-with-a-saved-card`. Create its PR: the feature is preselected and the title becomes `[12] Web Administration: <text typed>`.

**Acceptance Scenarios**:

1. **Given** no naming setting (the default), **Then** the branch name and PR title are proposed as today (007's `{id}-{title}`, the item's title), with no extra question.
2. **Given** "New module…" picked and `ops-tools` typed, **Then** the name uses it and `ops-tools` is added to `naming.lists.module` in the workspace settings.
3. **Given** a list placeholder whose list is empty, **Then** it is asked as free text.
4. **Given** a branch whose name does not match the branch template (made by hand), **Then** the PR's placeholders are asked, none preselected.
5. **Given** `rules.branches.namePattern` or `rules.pullRequests.titlePattern` set, **When** the typed name misses it, **Then** "Does not match the team pattern <pattern>" shows as a warning; Enter still creates it.

### Edge Cases

- An item whose tasks, links, related items or team plans could not be read: the rules that need them say nothing (constitution II).
- A field named in `rules.requiredFields` that the item's type does not have, or a type or state name it lists that the process does not: ignored, never reported.
- A completed PR without a PR task is history: no alert (old rule).
- An abandoned PR: never a task-PR alert, never a "not linked" alert.
- An area owned by no team that could be read: no "not in a sprint plan" alert.

## Requirements _(mandatory)_

### What changes from the old project

- **FR-001**: Every rule is off by default (except FR-013, which only repeats the organization's own policy) and has its own setting under `romeo-azdo.rules.` (constitution I). Settings are resource-scoped, so a team can commit them in a repository's `.vscode/settings.json` (as 024/FR-014).
- **FR-002**: The checked items are those of the requirement and bug categories (002), not a list of type names; "finished" is the Resolved or Completed state category, "started" the InProgress one, "open task" any task not Completed or Removed. No type, state or field name in the code; the texts use the item's own type and state names.
- **FR-003**: Work item rules (old ALERT ids): `tasksOpenWhenFinished` (1), `taskBranchNotLinked` (2), `taskPullRequestNotLinked` (8), `pullRequestTask` (3, 4, 5: the PR task is the child task linked to the PR; for a PR with none, once, an unlinked task whose title matches `rules.pullRequestTask.titlePattern`, default `\b(PR|Pull Request)\b` (whole words); the expected states are the InProgress and Completed categories; a completed PR flags each of its tasks still open, even when another of them is completed), `noTasksWhenStarted` (12), `duplicates` (9, 10: a duplicate and its original in the same iteration and in the same state category, the `states.categories` setting applied; when either category is unknown, the state names are compared), `notInSprintPlan` (14: while the item is not closed, each of its tasks that is not removed and sits in a sprint no team owning its area uses, e.g. one planned in another team's sprint; the item itself never, as 004/FR-001 lists it only on a sprint board), `requiredFields` (7: a list of `{ types, states, referenceNames }`, the fields' reference names (2026-12-05: was `fields`; a rule still using it is off and logged once), empty is off), `tagGroups` (13: a list of `{ name, tags, titleText? }`, empty is off; an item with more than one tag of a group is flagged, "Has 2 <name> tags (a, b): keep one"; with `titleText` set, a title containing it anywhere (case ignored) but no tag of the group is flagged, and so is a tag of the group without the text in the title; groups are checked independently).
- **FR-004**: `rules.alwaysShowAlerts` (off) is the old `filter.alwaysShowAlerts` (ALERT-SHOW-3) on 019's filters; it ignores snoozed alerts (054/FR-004).
- **FR-005**: The alert count: +1 per item with alerts on 024/FR-013's badge (its tooltip says so, next to the broken branches), and the status bar item "N to fix" placed as STATUSBAR-ORDER-1 among 011's and 024's items. Both count only alerts that are not snoozed (054/FR-004); neither shows with none.
- **FR-006**: PR rules under `rules.pullRequests.`: `titlePattern` (a regular expression, empty is off; an invalid one is off and logged once), `minDescriptionLength` (0 off), `minRequiredReviewers` (0 off: reviewers marked as required, not the author nor those who declined, a group counting as one; "Add 1 more required reviewer (team rule: at least 2)"), `requireLinkedWorkItem` (a requirement- or bug-level item linked), `autoCompleteNoBugTransition` (error: auto-complete would complete a linked bug-level item), `autoCompleteDeleteBranch`, `maxOpenDays` (working days, 0 off), `maxFilesChanged` (0 off). The texts keep the old form "(team rule: …)" with the value. `requireLinkedWorkItem` stays besides the "Check for linked work items" policy, which accepts any work item (to verify, FR-010).
- **FR-007**: The rules decide in pure modules with the old tests, adapted to FR-002 (constitution VI): alerts, fixes, PR warnings, the policy reviewer check, cautions, required changes, the badge count, the status bar order and the naming (template filling, branch parsing, slug, description).

### Request cost

- **FR-008**: The work item rules reuse what the sidebar already holds (019, 019b: items, tasks, their links, PR statuses). The extra reads, each only while a rule that needs it is on: the other side of duplicate links (one batch per refresh, cached by revision); the teams owning an area and their sprints (API-TEAM-6, team metadata freshness of 006).
- **FR-009**: The PR rules reuse 020's and 021's reads (reviewers, completion options, linked work items, files changed). Required changes: one changes read per PR head commit (API-PR-5), cached by commit; a failure is retried after a while, not every poll.
- **FR-010**: The calls not yet in docs/azure-devops-api.md (labels of a PR in the list and adding one; the changes of a PR between its base and head; whether a PR's policy evaluations carry their policy's settings, `minimumApproverCount` and `creatorVoteCounts` included; that the work item linking policy has no filter on the kind of item) are verified on the test organization before the code (constitution V).

### UI

- **FR-011**: Faithful ports, no canvas round: the alert lines of WorkItemCard (red lines; Compact: a count with the messages in the tooltip), the alerts banner, the PR card's warnings and caution highlights, the reviewer note, the Before completion alert rows. Stories: card with one and three alerts, compact card with the count, banner with hidden items, Show only these on, PR card with warnings and with both cautions, reviewer note. Both themes, 300 px.
- **FR-012**: The status bar item and the badge are native VS Code items (FR-005), not webview parts.

### Reviewers from the branch policy

- **FR-013**: For an active published PR whose target has a blocking, enabled "Minimum number of reviewers" policy (API-PR-8; several: the highest `minimumApproverCount`), the reviewers who can still approve are counted: every reviewer whatever their vote, not those who declined, not the author unless `creatorVoteCounts`. Fewer than the minimum: "Add N more reviewer(s) (branch policy: at least M approvals)" on the user's PR, "N reviewer(s) missing (branch policy: at least M approvals)" for a reviewer. Silent with a group among the reviewers (it may bring several approvers), with the policy met, with no such policy, or when the policies could not be read. On by default, no setting: no team convention, only the organization's policy said earlier. With `minRequiredReviewers` also short, one message: the larger shortfall. Cost: none when the evaluations 020 reads carry the settings; otherwise one read of the policy configurations per repository, kept as metadata.

### Name assistance

- **FR-014**: Templates: `branches.nameTemplate` (007) and `pullRequests.titleTemplate` (new; empty is today's title, the item's title). Known placeholders: `{id}`, `{title}`, `{type}`, `{user}` (007) and, in the PR title, `{ids}` (the linked work items' ids, comma-separated) and `{text}` (asked as free text). Any other `{name}` is a list placeholder. Both templates and every setting below are resource-scoped (FR-001), so a team commits them; 007's `nameTemplate` changes from application to resource scope.
- **FR-015**: `naming.lists` (an object of name → list of values, empty is off): each list placeholder is a quick pick of its list plus "New <name>…"; a new value is added to the list in the workspace settings (user settings with no folder), no prompt. An unknown placeholder or an empty list is asked as free text. Branch values are slugged as `{title}` is (007); PR values are kept as typed.
- **FR-016**: `branches.typeNames` (type name → branch word, e.g. `{ "Bug": "bugfix" }`; unmapped types keep 007's `{type}`). For the PR, the source branch is parsed with the branch template: a placeholder found there fills the same one in the title, and `naming.valueMaps` (`{ <name>: { from, values } }`) preselects a value from another one (the old module → feature); a branch that does not parse fills nothing. With `pullRequests.describeCommits` on (off by default, resource scope; off reads no commits), the new PR's description is a bullet list of the branch's commit subjects, oldest first (Azure DevOps adds the linked items itself).
- **FR-017**: `rules.branches.namePattern` (new, a regular expression, empty is off, invalid is off and logged once) and `rules.pullRequests.titlePattern` (FR-006) are checked as the user types: a mismatch is a warning under the input box, never a refusal.
- **FR-018**: `rules.alertOwner` (`shared`, default; or `assignee`) says who answers for the alerts of an item assigned to someone else that the sidebar lists for the user's tasks in it (004/FR-004). `shared`: every alert, as on the owner's card. `assignee`: only the alerts about one of the user's own tasks (`taskBranchNotLinked`, `taskPullRequestNotLinked`, `pullRequestTask`, `notInSprintPlan` on that task); the item's other alerts are left to its owner, so they add nothing to the banner, badge, status bar, Show only these or `alwaysShowAlerts`. The owner's card always has every alert; an item with no owner is treated as `shared`.

### Key Entities

- **Alert**: rule, message, and what its fix needs (branch, PR id, related or duplicate id).
- **PR warning**: text, severity (error or warning), concern (PR, merge), optional action (add the skip label).
- **Caution**: age or size text of an active published PR; never a warning.

## Success Criteria _(mandatory)_

- **SC-001**: With every rule off, the extension makes no request it did not make before this spec, but at most FR-013's policy read per repository (request log).
- **SC-002**: Each rule fires on the four test projects on a crafted item or PR, and stays silent on the same data with the rule off.
- **SC-003**: A rule turned on or off changes the cards, banner, badge and status bar within one refresh, without a reload.
- **SC-004**: The old tests pass, ported to process-neutral inputs.

## Assumptions

- The sidebar's items are the only ones checked (the timeline and the board do not show alerts).
- Hiding a PR warning per PR is not offered (as in the old project).
