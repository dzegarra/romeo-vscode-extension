# Feature Specification: My days off from my calendar

**Feature Branch**: `061-my-calendar-days-off`

**Created**: 2026-12-31

**Status**: Draft

**Input**: Owner, 2026-12-31: check whether my days off in Azure DevOps match the ones in my calendar, which today are kept in sync by hand. Optional, as many users will not want to give access to their calendar, and generic, with no code for one calendar provider. The team's days off would be a separate feature, turned on separately.

Builds on [045](../045-shared-capacity/spec.md) (days off: 045/FR-011, FR-012; taking part: 045/FR-004) and [051](../051-capacity-planner-ux/spec.md) (writes, lock, Changes, footer: 051/FR-009–FR-014, FR-017).

**Calendar link**: the private address at which a calendar provider publishes one calendar in the iCalendar (ICS) format. Whoever has it can read that calendar.

**Calendar day off**: a day that the linked calendar shows as a possible day off (FR-006).

## Clarifications

### Session 2026-12-31

- Q: How is the calendar read? → A: by a calendar link the user pastes; no sign-in to a provider.
- Q: Where do the differences show? → A: on the user's own row in the Capacity planner; no notifications.
- Q: Which teams does Add write to? → A: all the user's teams whose sprints cover the day, after a confirmation that lists them.
- Q: A day off only in Azure DevOps? → A: a quiet note with no action.
- Q: Absences with start and end times? → A: ignored, unless marked out of office for the whole working day.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Connect my calendar (Priority: P1)

A user runs "Connect my calendar…", reads what will be read and kept, pastes their calendar link, and sees at once how many days off it has. They can disconnect at any time. Someone who never connects sees no change and no reminder.

**Why this priority**: nothing else works without it, and trust is decided here.

**Independent Test**: paste a Google link whose calendar has the three test events of the Assumptions: the result counts only the working days of the busy ones. Restart VS Code: still connected. Disconnect: nothing of the calendar is left.

**Acceptance Scenarios**:

1. **Given** no calendar connected, **When** the user opens the Capacity planner, **Then** no calendar is read and no warning or note about calendars shows.
2. **Given** a link that answers with a web page, an error or nothing, **When** the user connects, **Then** nothing is saved and the message says what went wrong, without showing the link.
3. **Given** a connected calendar, **When** the user pastes another link that works, **Then** it replaces the first one.

---

### User Story 2 - Add the days off Azure DevOps lacks (Priority: P1)

In Members capacity, the user's own row says "Jan 4 – 8 in your calendar, not in Azure DevOps". Add lists the team sprints it will write to and, once confirmed, writes the days off.

**Why this priority**: it is the check people do by hand today.

**Independent Test**: test org, the user takes part in Teams A and B; the calendar has an all-day busy event on a working day of both current sprints. The row shows the day; Add names both team sprints; confirm: both list the day off in Azure DevOps, the difference goes, and Undo in Changes removes it from both.

**Acceptance Scenarios**:

1. **Given** a busy event from Friday to Sunday, **When** the teams work Monday to Friday, **Then** only Friday is a difference.
2. **Given** the plan is locked, **Then** the difference shows, and Add is disabled as the other days-off edits are (051/FR-013).
3. **Given** the day is off in Team A but not in Team B, **Then** it is no calendar difference: the existing warning covers it (045/FR-011).

---

### User Story 3 - Ignore what is not a day off (Priority: P2)

An all-day busy event can be a conference. The user presses Ignore and those days are not shown again.

**Why this priority**: without it, one false hint stays for the whole sprint.

**Independent Test**: ignore a difference, refresh and restart VS Code: it stays hidden. Restore it from the list: it shows again.

---

### User Story 4 - Days off my calendar lacks (Priority: P3)

In the same list, below the differences, a quiet line says "Only in Azure DevOps: Jan 15", so the user can fix their calendar.

**Why this priority**: useful to block the calendar, but capacity is already right.

**Independent Test**: a day off in Azure DevOps with no calendar event: the line shows in the list, with no button and no mark on the row.

### Edge Cases

- A read fails after the calendar was connected: FR-010; never "Only in Azure DevOps".
- An event moved or deleted in the calendar: its difference goes at the next read; days already added stay in Azure DevOps.
- A repeating event with moved or skipped occurrences: each occurrence counts on its real date.
- A repeating all-day event that ends with a time (Outlook writes the last day's local midnight): its last day counts.
- Two events on the same day: one calendar day off.
- An event across two sprints, or partly past: only days from today on, cut per team sprint as 045/FR-012 does.
- Days after a team's last sprint: not compared, since there is nowhere to write them.
- The user takes part in no team sprint of the release: nothing to compare, no message.
- A weekend, or a team day off in every team sprint that covers it: no difference.
- A private event with no details: only its dates and busy state are needed.

## Requirements _(mandatory)_

### Connect

- **FR-001**: **Off by default**: with no calendar connected, the extension reads no calendar and shows nothing about it, except the entry points: the commands "Connect my calendar…" and, once connected, "Disconnect my calendar", and a "Compare with my calendar…" link in the user's own days-off popover (045/FR-012).
- **FR-002**: **Connect** says, before the link is asked for: the link gives access to the whole calendar; the extension downloads it, keeps only dates, sends nothing of it anywhere, and never changes the calendar. The ICS link is the only way to connect, so no provider is asked for: the same message says where Google Calendar, Outlook and others keep the link. A provider is offered as a choice only once it has a connector of its own. The link field hides its text.
- **FR-003**: **Test**: a pasted link is read before it is saved. `https` and `webcal` (read over `https`) are accepted. Success: "Calendar connected: N possible days off in the next 3 months" (0 is a success). Failure: nothing is saved, and the message says which case it is: not reachable, refused, not a calendar, too large (FR-011).
- **FR-004**: **Storage**: the link, the calendar days off and the ignored days (FR-009) are kept only in VS Code's secret storage on this computer: never in settings, never synced. The link is shown nowhere once saved. Titles, descriptions, places and people are dropped as soon as the dates are worked out; they are never stored, logged or shown.
- **FR-005**: **Disconnect** deletes everything of FR-004 at once. Days already written to Azure DevOps stay.

### Compare

- **FR-006**: **Calendar days off**: the days of
  - an all-day event that the calendar marks busy or out of office;
  - an event with times that the calendar marks out of office and that covers, on that day in the computer's time zone, at least the project's daily target in hours (Capacity settings; 8 when the project has none or counts in days).

  Every other event is ignored, as are cancelled and tentative ones. Titles are never used to decide. The end date of an all-day event is the day after its last day; an Azure DevOps range includes its last day (API-TEAM-19).

- **FR-007**: **Differences**, for the signed-in user only, over the team sprints of the planner's release that they take part in, from today on:
  - **To add**: a calendar day off that is in none of their days off (045/FR-011) and is a working day, not a team day off, in at least one of those team sprints.
  - **Only in Azure DevOps**: a day of their own days off, on such a working day, that is no calendar day off.

  Consecutive days make one range; a weekend between them does not split it. The comparison is pure logic, tested with recorded calendar files and the four processes' fixtures (constitution VI).

- **FR-008**: **Show and add**: in Members capacity, the user's own row marks the days to add and opens a list of the ranges, each with **Add** and **Ignore**. Wording is "possible day off", as the event may be something else. Add asks for confirmation, naming the dates and each team sprint it writes to; it then writes as any days-off edit (045/FR-012, 051/FR-011–FR-014: lock, fresh read, conflict, Changes, Undo), on the days of the difference only (a weekend inside the range is not written), in every team sprint that covers them and that the user takes part in. It never removes a day off. In all three views, the footer's quiet notes (051/FR-017) say "N possible days off in your calendar"; a click opens the list in Members capacity. No notification, badge or dialog opens by itself.
- **FR-009**: **Ignore** hides those dates until they are restored. The list ends with "N ignored" and **Restore**. Ignored dates in the past are deleted.
- **FR-010**: **Unknown is silent** (constitution II): when the calendar cannot be read, the last dates read are used for up to 7 days for days to add, then none; "Only in Azure DevOps" needs a successful read in the last 24 hours. A quiet footer note says "Calendar not read since <date>", with Retry and Connect again. A team sprint whose capacity could not be read is left out.

### Reading and secrets

- **FR-011**: **Requests**: one download of the calendar per read, at most once every 24 hours, only while the Capacity planner is visible; also on the planner's Refresh, at Connect and on Retry. The windows of one computer share the dates. A read stops after 30 seconds or 20 MB. Comparing adds no request to Azure DevOps (the capacities are already read, 045/FR-017); Add costs what a days-off edit costs (051/FR-016).
- **FR-012**: **Where the link goes**: only to its own address, and to `https` addresses that address redirects to. No Azure DevOps token or account detail goes with it. Request logs name the feature, the status, the duration and the size, never the address; the log of request and answer bodies (037/FR-014) leaves calendars out.
- **FR-013**: **Constitution VII** says secrets go nowhere but Azure DevOps. This feature needs one more secret, so the implement change adds: "A calendar link the user pastes (061) is a secret too: it is sent only to its own address, and never logged." The same change edits 045/SC-005: nothing about people is stored by the extension, except the user's own calendar dates (FR-004).

### UI

- **FR-014**: `[UI:new]`, needs an approved canvas design first (700 px): the mark on the user's own row and the list of differences, with its confirmation. `[UI:variant]`: the capacity footer (the notes of FR-008 and FR-010) and the days-off popover (the link of FR-001). Connect uses VS Code's own input and messages. Stories, dark and light: to add, several ranges, only in Azure DevOps, ignored, nothing to compare, plan locked, writing, conflict, calendar not read.

### Key Entities

- **Calendar connection**: the link and the time of the last successful read; one per computer.
- **Calendar day off**: a date.
- **Ignored day**: a date the user said is no day off.
- **Difference**: a range of dates, its kind (to add, only in Azure DevOps) and, to add, the team sprints it would be written to.

## Success Criteria _(mandatory)_

- **SC-001**: With the link copied, a user connects their calendar and sees the result in under 1 minute.
- **SC-002**: A holiday missing in Azure DevOps is added to every team and sprint of the user in 2 clicks, once the plan is unlocked.
- **SC-003**: Every all-day busy event on a working day of the compared sprints is shown, and no free event, weekend or team day off is.
- **SC-004**: No title, description, place, person or link of a calendar is found in the settings, the logs or the stored data; after Disconnect, nothing of the calendar is left.
- **SC-005**: A user who never connects a calendar sees no request, note or warning about it.
- **SC-006**: No day off is written without a confirmation, and none is ever deleted by this feature.

## Out of scope

- Teammates' days off, and any sign-in to Microsoft 365 or Google.
- Writing to the calendar, and removing days off from Azure DevOps.
- Half days: Azure DevOps keeps whole days only.
- More than one calendar.

## Assumptions

- **Verified on 2026-12-31** with the private link of one personal Google calendar and three test events: a 3-day busy event has the day after its last day as its end; busy and free are told apart; a weekly event is one entry with a repeat rule; the link gives the whole history with details (1,896 events, 850 KB).
- **Verified on 2026-12-31** with the published link ("can view all details") of one Microsoft 365 work calendar: the company allows it; every event has `X-MICROSOFT-CDO-BUSYSTATUS` (busy, out of office, tentative, free); all-day events keep plain dates; time zones have Windows names, each defined in the file; a repeating all-day event ends with a time; 327 events, 660 KB, no redirect.
- Outlook on the web offered no way to publish a link with fewer details: the link always gives titles and places too (FR-004 drops them).
- Outlook published deleted events within a few minutes.
- **Not verified**: whether Google marks "out of office" in a link: only Google Workspace accounts have it, and none was at hand. Without the mark, all-day events still work and events with times are ignored (FR-006).
- A company can turn these links off; its users cannot use the feature.
- A provider may publish changes with a delay; the next read catches up.
- The user links the calendar where they put their days off.
