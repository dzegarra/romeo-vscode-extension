# Feature Specification: Snooze team rule alerts

**Feature Branch**: `054-snooze-rule-alerts`

**Created**: 2026-12-16

**Status**: Draft

**Input**: The owner wants to silence, for a few hours or days, the alerts and warnings that team rules (025) raise on work items and pull requests, when fixing them depends on something outside the user's hands (a reviewer on holiday, another team's sprint plan, a field only someone else can fill). The rest of the day's problems then stand out.

## Clarifications

### Session 2026-12-16

- Q: What is snoozed, one alert or everything an item has? → A: One alert (one rule on one item); the menu also offers all of an item's alerts at once. An alert that appears later still shows.
- Q: How does a snoozed alert look on the card? → A: Its line goes; the card keeps a faint "N snoozed" chip whose tooltip lists the alerts and until when. It leaves every count.
- Q: Does a snoozed PR warning stop blocking "Ready to merge"? → A: No. Snoozing removes the noise, not the fact: the PR stays not ready (and 052's ready-to-merge notification does not fire).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Snooze a work item alert (Priority: P1)

Right-clicking a work item with alerts offers **Snooze a team rule alert…** (next to Fix a broken team rule…, 025/US3). It lists the item's alerts that are not snoozed, plus "All N alerts" when there are several, then asks for how long (FR-003). The alert's red line leaves the card, which shows a faint "1 snoozed" chip instead; the item leaves the banner count, the badge, the "N to fix" status bar item and Show only these when it has no other alert. When the snooze ends the alert comes back by itself.

**Why this priority**: work item alerts are the ones that fill the sidebar and the badge; most of those a user cannot fix today are there (another team's sprint, a field someone else owns).

**Independent Test**: on the test org, turn on `rules.noTasksWhenStarted` and start a requirement with no tasks. Snooze its alert for 1 hour: the line goes, the chip says "1 snoozed", the banner, badge and status bar item go. Unsnooze it (US3): everything comes back without a refresh.

**Acceptance Scenarios**:

1. **Given** an item with two alerts, **When** the user snoozes one, **Then** the card shows the other's red line and a "1 snoozed" chip; the item still counts once in the banner, badge and status bar.
2. **Given** an item whose only alert is snoozed, **When** a new alert appears on it, **Then** the new alert shows and counts as usual.
3. **Given** a snoozed alert whose message changes ("2 open tasks" → "3 open tasks"), **Then** it stays snoozed (FR-002).
4. **Given** the snooze's end time passes with the sidebar open, **Then** the alert is back within a minute, with no request.

---

### User Story 2 - Snooze a pull request warning (Priority: P2)

On a PR card of the user (020) with team rule warnings, or a PR the user reviews with its reviewer note (025/US2), right-click offers **Snooze a team rule warning…**, with the same choices. The warning folds into the card's chip and stops lighting the PR station of the track (018) once none is left, but the PR stays not "Ready to merge" (Clarifications).

**Why this priority**: PR warnings are fewer, and a missing reviewer is often the case where the user can only wait.

**Independent Test**: set `rules.pullRequests.minRequiredReviewers` to 2 and publish a PR with one required reviewer. Snooze "Add 1 more required reviewer" until tomorrow: the warning folds into the chip, the track's PR station is no longer lit, the card still does not say Ready to merge.

**Acceptance Scenarios**:

1. **Given** a PR whose only warning is snoozed and whose policies pass, **Then** the card shows neither the warning nor "Ready to merge", and no 052 ready-to-merge notification fires.
2. **Given** the 025/FR-013 branch policy message, **Then** it can be snoozed like a team rule warning; on a PR the user reviews, each line of the reviewer note can be snoozed on its own.
3. **Given** a PR with an age or size caution (025, MYPR-CAUTION), **Then** the caution is not offered: cautions never count nor block.

---

### User Story 3 - See and end snoozes (Priority: P3)

The chip's tooltip lists each snoozed alert with its end ("until 15:30", "until Thu 18 Dec"). Right-clicking an item or PR with snoozed alerts offers **Unsnooze team rule alerts**, which ends all of them (with a pick when there are several). **Romeo: Show snoozed alerts** lists every snooze of the project, its item and its end; picking one ends it. The status bar item's tooltip and the Work tab banner add "M snoozed" when there is at least one.

**Why this priority**: snoozing is safe only if the user can find and undo it; the alerts come back by themselves anyway.

**Independent Test**: snooze two alerts on two items; Show snoozed alerts lists both; pick one: its alert is back on its card at once.

**Acceptance Scenarios**:

1. **Given** snoozes only, no alert left, **Then** no banner, badge count or status bar item (025/FR-005); the chips stay.
2. **Given** a snoozed alert, **When** the user opens the item's details, **Then** Before completion (012) still lists it, muted, with "snoozed until …".

### Edge Cases

- A rule turned off and on again: its snoozes still hold until their end.
- A snoozed alert that is fixed and breaks again before the end: still snoozed (snoozes end only by time or by the user).
- `rules.alertOwner` set to `assignee` (025/FR-018): only the alerts the user answers for are offered.
- Two VS Code windows on the same project: a snooze made in one applies in the other at its next render.
- An item or PR no longer listed (closed, merged, out of the sprint): its snoozes stay until their end, then go.
- A clock change or a laptop asleep past the end: the alert shows at the next check.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Snoozable: each work item alert (025/FR-003, including 029's fill and clear alerts), each PR warning of 025/FR-006 and US4, the branch policy message (025/FR-013), and each line of the reviewer note of a PR the user reviews (one line per rule). Not the cautions (`maxOpenDays`, `maxFilesChanged`), nor 052's events, nor anything that is not a team rule.
- **FR-002**: A snooze is for one alert, named by the project, the work item or PR id, the rule and the subject the alert is about when the rule names one (a task, a duplicate, a field, a tag group, a PR, a required change); never by its message, so a changed number in the text keeps it snoozed. An alert of the same rule about another subject is a different alert.
- **FR-003**: Durations, one quick pick: **1 hour**, **4 hours**, **Until tomorrow** (00:00 local time on the team's next working day, from the team settings already held (006); Monday to Friday when not held), **Until next week** (00:00 local time on the first working day of the next week), **Custom…** (a number of hours or days, at most 30 days; anything else is refused in the input box). The pick shows the end it gives ("until Thu 18 Dec").
- **FR-004**: While snoozed, an alert leaves the card's alert lines (the compact card's count included), the banner count, the activity bar badge, the "N to fix" status bar item, Show only these and `rules.alwaysShowAlerts`; a PR warning also leaves the PR's warning list and its track station (018). An item or PR whose alerts are all snoozed counts as having none. "Ready to merge" and 052's ready-to-merge notification ignore snoozes.
- **FR-005**: A card with snoozed alerts shows one chip "N snoozed" with the bell-slash codicon; its tooltip lists each snoozed alert's message and end. Before completion (012) lists the snoozed alerts after the others, muted, each ending "snoozed until …". The banner and the status bar item's tooltip add "M snoozed" (M items) when M > 0.
- **FR-006**: Menus (017's right-click, no card buttons, MENU-10): **Snooze a team rule alert…** on a work item with an alert not snoozed, **Snooze a team rule warning…** on a PR card with one, **Unsnooze team rule alerts** on one with a snoozed alert. The command **Romeo: Show snoozed alerts** lists the project's snoozes, soonest end first; with none it says "No snoozed alerts".
- **FR-007**: A snooze ends at its end time, by Unsnooze, or by Show snoozed alerts. A timer set to the soonest end re-renders the views when it comes, and each render leaves ended snoozes out; an ended snooze is deleted. Nothing else ends a snooze.
- **FR-008**: Snoozes are the user's own: kept in the extension's storage on this machine, shared by its windows, never written to Azure DevOps nor to settings (constitution III), never shared with the team.
- **FR-009**: Which alerts are snoozed, the end of each duration (working days and time zone given) and the clean-up of ended snoozes are decided in a pure module, tested with fixed clocks (constitution VI). Each alert and PR warning carries its rule and subject as data for this, not only its text.

### Request cost

- **FR-010**: None. Snoozing, its checks and its ends make no request; the rules read what they read today (025/FR-008, FR-009).

### UI

- **FR-011**: `[UI:variant]`, each with a canvas design approved before its code: the "N snoozed" chip on WorkItemCard (both densities) and PullRequestCard, a `snoozed` tone of Badge, wrapped in a small SnoozedChip that adds the tooltip; the muted snoozed row of BeforeCompletion and the "M snoozed" part of the Work tab Banner. The quick picks and the status bar tooltip are native. Stories: work item card with one alert and one snoozed, card with all snoozed, compact card, PR card with a snoozed warning, Before completion with a snoozed row, banner with snoozed items. Both themes, 300 px (Before completion also in the details panel at 700 px).

### Key Entities

- **Snooze**: project, work item or PR id, rule, subject (optional), end time. Its absence means "not snoozed".

## Success Criteria _(mandatory)_

- **SC-001**: A user snoozes an alert in at most 3 selections from the right-click (menu, alert, duration).
- **SC-002**: With every alert snoozed, the banner, badge and status bar item show nothing, and the request log shows no request this feature caused.
- **SC-003**: A snooze ends within a minute of its end time while the sidebar is visible, and at the next render otherwise.
- **SC-004**: The pure module's tests cover each duration across a weekend, a team with non-default working days and a daylight saving change in local time.

## Assumptions

- Snoozes are per user and per machine; Settings Sync does not carry them (a few-hours lifetime makes it not worth it).
- The timeline and the board show no alerts (025), so they have nothing to snooze.
- No setting turns the feature off: with no snooze, nothing changes.
