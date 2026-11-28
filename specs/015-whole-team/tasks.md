---
description: "Tasks of 015: Whole team in the Sprint timeline"
---

# Tasks: Whole team in the Sprint timeline

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: each `src/core/team/` module has a test written first (constitution VI); components have stories per state of the plan's UI table; the page extends `App.browser.test.tsx`.

**Organization**: by user story. US1 is the MVP, and US2 builds on it. Designs are **approved** (canvas page "Sprint timeline", boards "015 Whole team", 2026-11-28), so no design task: each UI task reads its board (Artifact `read`) and docs/design-system.md, uses tokens only, and ends with "Self-check: ui-check". Old code paths: see plan.md. No process-specific names (constitution I).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (other files, no dependency on an unfinished task)
- **[UI:port] / [UI:variant]**: the path from the plan's UI table
- Paths from the repository root; tests next to their module; commit per phase on `main`.

---

## Phase 1: Setup

- [ ] T001 Verify on the test org the Capacity answer with days off (`…/iterations/{id}/capacities`: member shape, `daysOff` ranges, identity id vs sign-in name) and the team members read; record as API-TEAM-19 in docs/azure-devops-api.md (FR-011).
- [ ] T002 [P] Add settings `ado.team.people` (array of `{id, name, uniqueName?}`) and `ado.team.teams` (array of `{id, name}`), user level, to `package.json`; feature name `teamView` for the request log.
- [ ] T003 [P] Extend `src/core/timeline/noProcessNames.test.ts` to also scan `src/core/team/`, and add a test that no file in `src/core/team/` imports from `core/timeline` (SC-004).

---

## Phase 2: Foundational (blocks every story)

- [ ] T004 [P] Add `teamMembers` (`GET _apis/projects/{p}/teams/{t}/members`, API-PPL-1) to `src/azdo/endpoints/teams.ts`, tested on a fixture.
- [ ] T005 [P] Add `teamCapacity` (`…/iterations/{id}/capacities`, API-TEAM-15/19) to `src/azdo/endpoints/work.ts`, tested on a fixture.
- [ ] T006 [P] Test first, then `src/core/team/scope.ts`: `parseScope` (`"mine" | "team"`, default `mine`) and the scope key (FR-001).
- [ ] T007 [P] Test first, then `src/core/team/people.ts`: parse the settings (ignore entries without id or name, repeated ids: FR-002, TEAM-1), toggle person / team, candidates (their teams' members and chosen people, by name; never the user), teams → members (a person both picked and in a ticked team once, locked "via <team>"), filter (every typed word in the name or sign-in name).
- [ ] T008 [P] Test first, then `src/core/team/attempt.ts`: attempt key = user store revision + people/teams hash + iterations + refresh count (FR-007).
- [ ] T009 `src/store/teamPeopleStore.ts` (+ test): the two settings (writes at once, follows hand edits), scope in `globalState` `ado.team.scope`, members cache one hour with one read per team and at most 6 in flight, an unreadable team offers no members and keeps chosen people; change events. Depends on T004, T006, T007.
- [ ] T010 `src/webview/timelineProtocol.ts` (+ test): add `scope`, `people` (picker), `personSections`, `daysOff` to the model; page messages `setScope`, `togglePerson`, `toggleTeam`, `clearPeople`, `openPeople`, `retryTeam`, `foldPerson`, limits as in 014 (ids ≤ 64 chars, arrays ≤ 200).

---

## Phase 3: User Story 1 - Choose the scope and the people (P1) 🎯 MVP

**Goal**: a Mine / Whole team toggle and a People picker in the timeline header; the choice survives a reload.

**Independent Test**: tick a team and a person, reload: choice and scope are kept; a hand edit of the setting updates the picker.

- [ ] T011 [P] [US1] [UI:variant] `ScopeToggle` in `src/webview/components/ScopeToggle/`: variant of old `Segment` (port as-is) on our `DensityToggle` look; two values, disabled while not connected; stories. Reference: board "015 Whole team". Self-check: ui-check.
- [ ] T012 [P] [US1] [UI:port] `PeopleButton` in `src/webview/components/PeopleButton/`: port old `PeopleButton` as-is; none chosen, "People N ▾", open; stories. Reference: board "015 Whole team". Self-check: ui-check.
- [ ] T013 [P] [US1] [UI:port] `PeoplePicker` in `src/webview/components/PeoplePicker/`: port old `PeoplePicker` and generalize with a Teams list above People (chosen first, then candidates; locked "via <team>"); filter, no match, teams loading/failed, Clear; generic props so the Track board can reuse it; stories. Reference: board "015 Whole team". Self-check: ui-check.
- [ ] T014 [US1] [UI:variant] `TimelineHeader` in `src/webview/components/TimelineHeader/`: add the scope toggle and, in Whole team, the People button with its picker; no runtime text in the header (FR-012). After T011–T013.
- [ ] T015 [US1] Extend `src/store/timelineController.ts` (+ test): scope and people from `teamPeopleStore`, handle `setScope`, `togglePerson`, `toggleTeam`, `clearPeople`, `openPeople` (members only when the picker opens); put `scope` and `people` in the model. Depends on T009, T010.
- [ ] T016 [US1] Route the new messages in `src/views/timelinePanel.ts` and wire `App.tsx` in `src/webview/timeline/`; story "Whole team: nobody chosen"; browser test: tick a team and a person, saved at once. Depends on T014, T015.

**Checkpoint**: plan.md Check 1.

---

## Phase 4: User Story 2 - One section per person (P1)

**Goal**: one section per person under the same axis, with read-only rows and the footer messages.

**Independent Test**: with two people chosen on the test organization, each has a section with exactly their items of the chosen iterations.

- [ ] T017 [P] [US2] Test first, then `src/core/team/query.ts`: WIQL like 004's builder with `assignedTo IN (people)` (sign-in name, else display name, quotes doubled) instead of `@Me`, the chosen iterations' paths, the team's requirement backlog types and bugs per team setting (API-TEAM-5), not Removed; nobody chosen gives no query (FR-004). No `IN GROUP` (API-WIQL-12).
- [ ] T018 [P] [US2] Test first, then `src/core/team/pullRequests.ts`: link the project's active list and the completed list since the first chosen iteration's start (API-PR-9) to the items shown; list the linked PRs neither list has for a single read; reuse 008's active list (FR-006).
- [ ] T019 [P] [US2] Test first, then `src/core/team/links.ts`: the text after the bar: "your review 5 h", "<name> waits", "your #N waits on it".
- [ ] T020 [P] [US2] Test first, then `src/core/team/summary.ts`: section summary (TIMELINE-25): for the user "2 need you · 1 asleep"; for others up to three of "your #N waits on <name>", "N reviews for you", "N PRs wait for <name>'s review", "waiting on reviewers", "N asleep".
- [ ] T021 [US2] `src/store/teamWorkStore.ts` (+ test): `request()`, `TeamSnapshot` (idle / loading / failed / ready; people, items, PRs, CI by `prBuilds` API-BLD-2 keyed by last commit while nothing pending, waiting empty), one query then batch reads of 200, items already in the user's store not read again (FR-005), at most 6 requests in flight, closed PRs read once and kept, members and other teams' iterations one hour (FR-008), loads only while a whole-team view is visible, in Whole team, and only for a new attempt key (FR-007), a failure waits for a key change or Retry, log `teamView`. Depends on T017, T018, T008, T009.
- [ ] T022 [US2] Test first, then `src/core/timeline/teamSections.ts` and extend `viewModel.ts`: snapshot → person sections (You first, then by name, also without items; start at task activation, else the item's, approximate; read-only rows; folds per person in `ado.timeline.folds`; rows collapsed at first; 014 density and IN PROGRESS / DONE grouping). Depends on T019, T020, T021.
- [ ] T023 [US2] [UI:port] `PersonSection` in `src/webview/components/PersonSection/`: port and generalize the person header of old `Sections.tsx` with `Avatar` and `TimelineSection`; header (avatar, name, summary), rail in the avatar colour, folded/open, no items ("No work item in these iterations"), skeleton rows, "You"; stories. Reference: board "015 Whole team". Self-check: ui-check.
- [ ] T024 [US2] [UI:variant] `TimelineRow`, `TimelineChildRows` in `src/webview/components/`: read-only variant (no buttons, no Create pull request, no Checkout, "CI failed" without details), link text after the bar, approximate start; stories. Reference: board "015 Whole team". Self-check: ui-check.
- [ ] T025 [US2] [UI:variant] `TimelineFooter` (and the `Screens/Timeline` stories): team loading, errors with Retry, the nobody-chosen hint "Only your work is shown. Choose teammates or a whole team with People to see their work under yours.", asleep owners named in Whole team (FR-012). Reference: board "015 Whole team". Self-check: ui-check.
- [ ] T026 [US2] Wire `timelineController.ts` to call `teamWorkStore.request()` on draw while visible, send `personSections`, `foldPerson`, `retryTeam`; expanding another person's row reads its PR phases as 014 US2, once; extend `App.tsx` and `App.browser.test.tsx` (Whole team: nobody chosen, loading, ready, failed). Depends on T022–T025.

**Checkpoint**: plan.md Checks 2, 3, 5.

---

## Phase 5: User Story 3 - What waits for each person's review (P2)

**Goal**: WAITING FOR REVIEW under each other person's rows.

**Independent Test**: the second identity reviewer of a PR of the user: the row shows in their section, labelled "your PR".

- [ ] T027 [US3] Test first, then waiting in `src/core/team/pullRequests.ts`: per person from the active list's reviewers (no request per person): open, published, person a reviewer (not a group) with no vote or declined, not the author; label "<author> · required" or "your PR"; none when the axis lacks today (TIMELINE-58).
- [ ] T028 [US3] Draft publication date in `src/core/team/pullRequests.ts` and `teamWorkStore.ts`: from the PR's threads, read once per PR, at most 20 per load, the creation date until then (TEAM-6); tests.
- [ ] T029 [US3] [UI:variant] Waiting for review per person in `PersonSection` and `TimelineRow`: variant of 014's waiting section (open, folded, absent, publication loading), read-only rows from publication to now. Reference: board "015 Whole team". Self-check: ui-check. Depends on T027, T028.

---

## Phase 6: User Story 4 - Days off (P3)

**Goal**: days off from the sprint's Capacity hatched over rows, marked in headers and on the axis.

**Independent Test**: enter a day off for the second identity in a test project's current sprint; it is hatched in their section.

- [ ] T030 [P] [US4] Test first, then `src/core/team/daysOff.ts`: Capacity + team days off → `DaysOff` (`byPerson`, `axisDaysOff`): a day off of every team read becomes an axis day off (014 working days), else a day off of the team's members; matched by identity id, else sign-in name; current sprint only; an unreadable Capacity gives nothing, silently (FR-011).
- [ ] T031 [US4] `src/store/daysOffStore.ts` (+ test): one Capacity and one team days off read per set of team sprints, kept one hour, in Mine and in Whole team; feature `teamView`. Depends on T005, T030.
- [ ] T032 [US4] Extend `viewModel.ts` and `timelineController.ts`: `daysOff` spans per row, "OFF" and "N days off" in the section summary, avatars per axis day (user amber, three at most then "+N"); tests. Depends on T031.
- [ ] T033 [US4] [UI:variant] `TimelineAxis` (who-is-off avatars per day, tooltip "Off on We 4: <name>, You"), `TimelineRow` (hatch in the other direction, pointer going through) and `PersonSection` ("OFF" in the header, tooltip "<name> · off We 4 – Th 5"); Mine shows the user's own days off over all rows and "OFF" at the top (TIMELINE-60..62); stories "Mine with days off". Reference: board "015 Whole team". Self-check: ui-check. Depends on T032.

---

## Phase 7: Polish

- [ ] T034 [P] Document the team data layer in docs/architecture.md and the timeline docs; update `specs/README.md`.
- [ ] T035 Run the usage report: first Whole team load ≤ 12 `teamView` requests for 5 people and 40 items, reopening within the hour reads no members, a hidden tab or Mine none.
- [ ] T036 Run lint, type check and all tests; walk plan.md Checks 1–6 on the test org.

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 and US4 (these two are independent of each other, and both need US2) → Polish.
- MVP: Phases 1–3 (US1).
