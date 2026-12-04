# Tasks: Team rules (opt-in)

**Input**: [spec.md](spec.md), [plan.md](plan.md). Tests are ported from OLD (`vscode-azdo-workitems`, SC-004) and sit beside each module. Every UI task is a faithful `[UI:port]` (FR-011): no canvas round; stories in both themes at 300 px.

## Phase 1: Foundational

- [ ] T001 Verify on the test org the FR-010 calls (PR labels in the list + adding one; iteration changes base→head; whether policy evaluations carry `minimumApproverCount` / `creatorVoteCounts`; the linking policy's item kind; repository path check) and record them as API-PR-11 to 14 in docs/azure-devops-api.md, before any code (constitution V).
- [ ] T002 `src/core/rules/settings.ts` (+ test): read and validate `romeo-azdo.rules.*` (FR-001, FR-003, FR-004, FR-006; invalid regex → off, logged once); resource-scope settings in package.json; `src/store/rulesStore.ts` skeleton that recomputes on `onDidChangeConfiguration("romeo-azdo.rules")` and drops reads of rules turned off (SC-003).

**Checkpoint**: settings readable, API facts recorded.

---

## Phase 2: User Story 1 - Work item alerts (P1) 🎯 MVP

**Goal**: red alert lines, banner with Show only these, badge count, "N to fix" status bar item. **Independent Test**: spec US1.

- [ ] T003 [US1] Port `alerts.ts`, `tagGroups.ts` (FR-003, new), `alertCount.ts` and `beforeCompletion.ts` (alerts first) to `src/core/rules/` and `src/core/details/`, by category (FR-002), with the old tests adapted; unread inputs → silent (plan Decisions "Alert inputs").
- [ ] T004 [US1] `rulesStore.ts` reads for FR-008: other side of duplicate links (one batch per refresh, cached by id + revision) and area owner teams + sprints (API-TEAM-6, team metadata), each only while its rule is on; `sidebarStore.ts` builds `AlertInput` per item from 019/019b data and attaches `alerts[]` to the card models (`core/cards/workItemCard.ts`, `models.ts`).
- [ ] T005 [US1] `core/sidebar/filters.ts`: `alwaysShowAlerts` (FR-004) and the "only alerts" flag; `src/webview/protocol.ts`: `alertsBanner { shown, hidden }`, `showOnlyAlerts { on }`.
- [ ] T006 [US1] Add `rulesToFix` (priority 86, right of myPullRequests) to `src/core/statusBar/order.ts` with its test; `src/vscode/rulesStatusBar.ts` ("N to fix", hidden at 0, click → `romeo-azdo.showWorkToFix`: Work tab, Show only these on); `activityBadge.ts` source "rules" (+1 per item with alerts, tooltip line); wire in `extension.ts`, package.json (FR-005, FR-012).
- [ ] T007 [US1] [UI:port] Port the alert lines of WorkItemCard (red lines; Compact: a count with messages in the tooltip), the alerts Banner (count, hidden by filters, Show only these) and the Before completion alert rows from OLD `Banners.tsx` and the old card, in `src/webview/components/` and `src/webview/myWork/WorkTab.tsx`: map to tokens, generic data. Stories: one and three alerts, compact count, banner with hidden items, Show only these on, alerts first/none. Reference: OLD components and README "Alerts" (kept outside the repo). Self-check: ui-check

**Checkpoint**: US1 works on the test org with `rules.tasksOpenWhenFinished` on and off (SC-003).

---

## Phase 3: User Story 2 - Pull request team rules (P1)

**Goal**: warnings and cautions on PR cards, reviewer note, branch-policy reviewer check, not Ready to merge. **Independent Test**: spec US2.

- [ ] T008 [US2] Port `prWarnings.ts` (rule + auto-complete warnings, reviewer wording), `cautions.ts`, `policyReviewers.ts` (FR-013, the one-message merge with `minRequiredReviewers`) to `src/core/rules/` with the old tests adapted (FR-006, FR-007); linked-work-item and auto-complete rules silent until the links are read (scenario 2.4).
- [ ] T009 [US2] `pullRequestStore.ts` feeds the rules from 020/021 data (reviewers, completion options, linked items, files changed, policy evaluations; one `policy/configurations` read per repository only if T001 shows settings missing); `core/cards/pullRequestCard.ts`, `models.ts`: `warnings[]`, `cautions`, `reviewerNote`; "ready" off on an error-level warning; `core/track/` PR station lit (018).
- [ ] T010 [US2] [UI:port] Port the PR card's warnings, age and size caution highlights (rule in the tooltip) and the reviewer note from OLD `myPullRequests` / `reviewCard.ts` into `src/webview/components/PullRequestCard` and `PrsTab.tsx`: tokens, generic data. Stories: error, warning, age, size, both, reviewer note one/several. Reference: OLD PR card (kept outside the repo). Self-check: ui-check

**Checkpoint**: Checks 3 of plan.md pass.

---

## Phase 4: User Story 3 - Fix a broken rule (P2)

**Goal**: **Fix a broken team rule…** in the work item right-click menu. **Independent Test**: spec US3. Needs US1.

- [ ] T011 [US3] Port `alertFixes.ts` to `src/core/rules/` with its test, plus one "Change the state of #id" per open task (GAP-30); `core/menu/catalog.ts` entry; `src/commands/rules.ts` `fixRule` (quick pick, reuses 017's change state, add task, link branch, link PR, open item; asks first and says what it writes, constitution III); package.json command and menu.

---

## Phase 5: User Story 4 - Required changes (P3)

**Goal**: generic changelog check with skip label. **Independent Test**: spec US4. Needs US2.

- [ ] T012 [US4] `core/rules/requiredChanges.ts` (+ test, ported from OLD `buildNotes`): glob (`*` within a folder, `**` across), skip label, decision; endpoints `prLabels` / `addPrLabel` / changes base→head in `azdo/endpoints/pullRequests.ts` and `pathExists` in `git.ts` as T001 recorded; `rulesStore.ts` caches by head commit (disk cache for the changes; failure retried after 10 min), repository check once per repository + pattern.
- [ ] T013 [US4] Wire the warning and its **Add label** action (`addSkipLabel { prKey, label }` in `protocol.ts`, `commands/rules.ts` `addSkipLabel`, asks first) into the PR card from T009/T010; story "Add label" action. Self-check: ui-check

---

## Phase 6: Polish

- [ ] T014 Run the Checks of plan.md (1–6) on the test org, including the request log with every rule off (SC-001); fix gaps; docs/migration-inventory.md "Alerts banner" updated.

---

## Dependencies

Phase 1 → US1 and US2 (independent of each other) → US3 (needs US1) → US4 (needs US2) → Polish.

## Implement chats (approved 2026-12-04, to save tokens)

1. **Chat 1**: T001–T002 (Foundational), US1 (T003–T007), US3 (T011). If the chat is heavy after US1, close it there and move US3 to chat 3 (it only needs US1's code on disk).
2. **Chat 2**: US2 (T008–T010).
3. **Chat 3**: US4 (T012–T013) and Polish (T014).

Each chat delegates its tasks to Sonnet sub-agents and commits at its end, with the tasks ticked in the same commit.
