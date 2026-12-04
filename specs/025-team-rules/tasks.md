# Tasks: Team rules (opt-in)

**Input**: [spec.md](spec.md), [plan.md](plan.md). Tests are ported from OLD (`vscode-azdo-workitems`, SC-004) and sit beside each module. Every UI task is a faithful `[UI:port]` (FR-011): no canvas round; stories in both themes at 300 px.

## Phase 1: Foundational

- [x] T001 Verify on the test org the FR-010 calls (PR labels in the list + adding one; iteration changes base→head; whether policy evaluations carry `minimumApproverCount` / `creatorVoteCounts`; the linking policy's item kind; repository path check) and record them as API-PR-11 to 14 in docs/azure-devops-api.md, before any code (constitution V).
- [x] T002 `src/core/rules/settings.ts` (+ test): read and validate `romeo-azdo.rules.*` (FR-001, FR-003, FR-004, FR-006; invalid regex → off, logged once); resource-scope settings in package.json; `src/store/rulesStore.ts` skeleton that recomputes on `onDidChangeConfiguration("romeo-azdo.rules")` and drops reads of rules turned off (SC-003).

**Checkpoint**: settings readable, API facts recorded.

---

## Phase 2: User Story 1 - Work item alerts (P1) 🎯 MVP

**Goal**: red alert lines, banner with Show only these, badge count, "N to fix" status bar item. **Independent Test**: spec US1.

- [x] T003 [US1] Port `alerts.ts`, `tagGroups.ts` (FR-003, new), `alertCount.ts` and `beforeCompletion.ts` (alerts first) to `src/core/rules/` and `src/core/details/`, by category (FR-002), with the old tests adapted; unread inputs → silent (plan Decisions "Alert inputs").
- [x] T004 [US1] `rulesStore.ts` reads for FR-008: other side of duplicate links (one batch per refresh, cached by id + revision) and area owner teams + sprints (API-TEAM-6, team metadata), each only while its rule is on; `sidebarStore.ts` builds `AlertInput` per item from 019/019b data and attaches `alerts[]` to the card models (`core/cards/workItemCard.ts`, `models.ts`).
- [x] T005 [US1] `core/sidebar/filters.ts`: `alwaysShowAlerts` (FR-004) and the "only alerts" flag; `src/webview/protocol.ts`: `alertsBanner { shown, hidden }`, `showOnlyAlerts { on }`.
- [x] T006 [US1] Add `rulesToFix` (priority 86, right of myPullRequests) to `src/core/statusBar/order.ts` with its test; `src/vscode/rulesStatusBar.ts` ("N to fix", hidden at 0, click → `romeo-azdo.showWorkToFix`: Work tab, Show only these on); `activityBadge.ts` source "rules" (+1 per item with alerts, tooltip line); wire in `extension.ts`, package.json (FR-005, FR-012).
- [x] T007 [US1] [UI:port] Port the alert lines of WorkItemCard (red lines; Compact: a count with messages in the tooltip), the alerts Banner (count, hidden by filters, Show only these) and the Before completion alert rows from OLD `Banners.tsx` and the old card, in `src/webview/components/` and `src/webview/myWork/WorkTab.tsx`: map to tokens, generic data. Stories: one and three alerts, compact count, banner with hidden items, Show only these on, alerts first/none. Reference: OLD components and README "Alerts" (kept outside the repo). Self-check: ui-check

**Checkpoint**: US1 works on the test org with `rules.tasksOpenWhenFinished` on and off (SC-003).

---

## Phase 3: User Story 2 - Pull request team rules (P1)

**Goal**: warnings and cautions on PR cards, reviewer note, branch-policy reviewer check, not Ready to merge. **Independent Test**: spec US2.

- [x] T008 [US2] Port `prWarnings.ts` (rule + auto-complete warnings, reviewer wording), `cautions.ts`, `policyReviewers.ts` (FR-013, the one-message merge with `minRequiredReviewers`) to `src/core/rules/` with the old tests adapted (FR-006, FR-007); linked-work-item and auto-complete rules silent until the links are read (scenario 2.4).
- [x] T009 [US2] `pullRequestStore.ts` feeds the rules from 020/021 data (reviewers, completion options, linked items, files changed, policy evaluations; one `policy/configurations` read per repository only if T001 shows settings missing); `core/cards/pullRequestCard.ts`, `models.ts`: `warnings[]`, `cautions`, `reviewerNote`; "ready" off on a rule warning; `core/track/` PR station lit (018).
- [x] T010 [US2] [UI:port] Port the PR card's warnings, age and size caution highlights (rule in the tooltip) and the reviewer note from OLD `myPullRequests` / `reviewCard.ts` into `src/webview/components/PullRequestCard` and `PrsTab.tsx`: tokens, generic data. Stories: error, warning, age, size, both, reviewer note one/several. Reference: OLD PR card (kept outside the repo). Self-check: ui-check

**Checkpoint**: Checks 3 of plan.md pass.

---

## Phase 4: User Story 3 - Fix a broken rule (P2)

**Goal**: **Fix a broken team rule…** in the work item right-click menu. **Independent Test**: spec US3. Needs US1.

- [x] T011 [US3] Port `alertFixes.ts` to `src/core/rules/` with its test, plus one "Change the state of #id" per open task (GAP-30); `core/menu/catalog.ts` entry; `src/commands/rules.ts` `fixRule` (quick pick, reuses 017's change state, add task, link branch, link PR, open item; asks first and says what it writes, constitution III); package.json command and menu.

---

## Phase 5: User Story 4 - Required changes (P3)

**Goal**: generic changelog check with skip label. **Independent Test**: spec US4. Needs US2.

- [x] T012 [US4] `core/rules/requiredChanges.ts` (+ test, ported from OLD `buildNotes`): glob (`*` within a folder, `**` across), skip label, decision; endpoints `prLabels` / `addPrLabel` / changes base→head in `azdo/endpoints/pullRequests.ts` and `pathExists` in `git.ts` as T001 recorded; `rulesStore.ts` caches by head commit (disk cache for the changes; failure retried after 10 min), repository check once per repository + pattern.
- [x] T013 [US4] Wire the warning and its **Add label** action (`addSkipLabel { prKey, label }` in `protocol.ts`, `commands/rules.ts` `addSkipLabel`, asks first) into the PR card from T009/T010; story "Add label" action. Self-check: ui-check

---

## Phase 6: User Story 5 - Name assistance for branches and PRs (P2)

**Goal**: the old guided branch and PR naming as templates with pick lists. **Independent Test**: spec US5. Independent of US1–US4 (native quick picks, no webview).

- [x] T014 [US5] Verify on the test org the commits of a branch not in its target before a PR exists (`commits` with `searchCriteria.compareVersion`, or another call) and record it in docs/azure-devops-api.md (constitution V); then `src/core/naming/fill.ts` (template → steps, list placeholders, values parsed from a branch with its template, `valueMaps`), `pattern.ts` (FR-017), `core/branches/name.ts` (`typeNames`), `core/pullRequests/create.ts` (`titleTemplate`, `{ids}`, `{text}`, description from commit subjects, oldest first), each with tests ported from OLD `naming.test.ts`; settings of FR-014..FR-017 in package.json and `vscode/settings.ts`, `branches.nameTemplate` to resource scope.
- [x] T015 [US5] Wire the steps into 007's Create branch (`vscode/branchActions.ts`, `branchUi.ts`) and 020's Create pull request (`vscode/pullRequestActions.ts`): one quick pick per list step with "New <name>…" (saves to `naming.lists` in the workspace settings, Global with no folder), the template as the box title, the pattern mismatch as a Warning-severity `validateInput` (git's ref rules stay errors), the description on the created PR; tests of both flows with the UI injected; no setting → today's names (scenario 5.1).

---

## Phase 7: Polish

- [x] T016 Run the Checks of plan.md (1–7) on the test org, including the request log with every rule off (SC-001); fix gaps; docs/migration-inventory.md "Alerts banner" updated. Harness: all passed (2026-12-04), results in plan.md; fixes: unlinked item read as links unread (myWorkStore), one repository check per repository (rulesStore), "at least 1 approval". Owner checked in VS Code (2026-12-04): all works.

---

## Dependencies

Phase 1 → US1 and US2 (independent of each other) → US3 (needs US1) → US4 (needs US2) → Polish. US5 needs only Phase 1 and can run any time before Polish.

## Implement chats (approved 2026-12-04, to save tokens)

1. **Chat 1**: T001–T002 (Foundational), US1 (T003–T007), US3 (T011). If the chat is heavy after US1, close it there and move US3 to chat 3 (it only needs US1's code on disk).
2. **Chat 2**: US2 (T008–T010).
3. **Chat 3**: US4 (T012–T013).
4. **Chat 4**: US5 (T014–T015) and Polish (T016). US5 shares no file with US2 or US4 but package.json, so it may run before them if wanted; Polish stays last.

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked in the same commit.

---

## Phase 8: Convergence

Found while testing on a real project (2026-12-04): the naming and rules code is wired (`namingFlow.ts`, `branchActions.ts`, `pullRequestActions.ts`), but nothing explains how `rules.branches.namePattern` and `rules.pullRequests.titlePattern` relate to the templates that build the names. Only `docs/guide/settings.md` rows exist.

- [x] T017 HIGH: add a "Name your branches and pull requests" section to docs/guide/branches-and-pull-requests.md: templates build the name, patterns only check it (warning under the box, Enter still creates it); placeholders, `naming.lists` with "New <name>…" saved to workspace settings, `branches.typeNames`, `naming.valueMaps`, `titleTemplate`, `describeCommits`; the US5 worked example (settings + resulting branch and PR title); fix the stale step 3 and 3 of "Create a pull request" to describe the placeholder questions per US5 (partial, US5/FR-014..FR-017)
- [x] T018 MEDIUM: in package.json and docs/guide/settings.md, make `rules.branches.namePattern` and `rules.pullRequests.titlePattern` say what they do (checked as you type at creation, never refuses; `titlePattern` also warns on your existing PRs' cards), give an example regex, and point to `branches.nameTemplate` / `pullRequests.titleTemplate` as the settings that build the name (partial, FR-017 / FR-006)
- [x] T019 LOW: add docs/guide/team-rules.md (alerts on cards, banner and Show only these, badge and "N to fix", Fix a broken team rule…, PR warnings and cautions, required changes with an example, branch-policy reviewers) with the `rules.*` settings grouped as a starter example, link it from docs/guide/README.md and settings.md; confirm the owner wants a user-facing page (partial, US1..US4 / FR-001)
