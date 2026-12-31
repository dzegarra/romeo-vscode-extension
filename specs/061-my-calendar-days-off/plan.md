# Implementation Plan: My days off from my calendar

**Branch**: `061-my-calendar-days-off` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/061-my-calendar-days-off/spec.md`

## Summary

The host downloads the calendar link, turns it into a list of dates and drops the rest. The dates, the link and the ignored days are one secret. The Capacity planner page receives the dates only, compares them with the capacities it already holds, and shows the differences on the user's own row. Add reuses the write behind "Copy to the other teams" (045/FR-011), which already adds a range to every team sprint that lacks it and keeps the rest. No code depends on the calendar provider, except the help text of Connect.

## Technical Context

**Primary Dependencies**: one new runtime dependency, `ical.js` 2.2.1 (Decisions).

**Storage**: one entry in VS Code's secret storage; nothing on disk, in settings or in `globalState`.

**Testing**: made-up calendar files in the shape of Google's (checked on 2026-12-31) and of Outlook's (added by the Outlook piece). No real calendar is ever committed.

**Performance Goals**: no request to Azure DevOps to compare; one calendar download per 24 hours and computer (FR-011).

**Constraints**: the extension host must not freeze while a calendar is read (Decisions, "Filter, then expand").

**Scale/Scope**: a calendar of 1,900 events and 850 KB is normal; the limit is 20 MB.

## Constitution Check

- I: no process, state or activity name; no provider name outside the help text. ✅
- II: FR-010; a calendar that could not be read never produces "Only in Azure DevOps". ✅
- III: Add is an explicit action with a confirmation, behind the plan lock and the conflict test. ✅
- IV: FR-011. ✅
- V: no new Azure DevOps fact (API-TEAM-19, API-TEAM-21). The calendar facts and their date are in the spec's Assumptions. ✅
- VI: reading a calendar's text and comparing are pure modules. ✅
- VII: **amended** by FR-013, in the same commit as the code that stores the link. ⚠️ See Complexity Tracking.
- VIII, IX: the new list has a blocking design task. ✅

## Project Structure

```text
src/core/calendar/
├── link.ts              # accepts https and webcal, rejects the rest; the failure cases (FR-003)
├── daysOff.ts           # calendar text → dates, from today to 400 days ahead (FR-006)
├── compare.ts           # dates + capacities → differences (FR-007)
└── fixtures/            # made-up .ics files
src/calendar/download.ts # the request: limits, redirects, no credentials, log line (FR-011, FR-012)
src/store/calendarStore.ts      # the secret, the 24 hours, ignore, restore, disconnect (FR-004, FR-005, FR-009)
src/commands/calendar.ts        # Connect and Disconnect (FR-001 to FR-003)
src/extension.ts                # wiring only
src/webview/plannerProtocol.ts  # the messages below
src/webview/planner/
├── useCalendar.ts       # the state and the comparison for the page
└── CapacityPlanner.tsx  # the footer notes; opens the list
src/webview/components/
├── CalendarDaysOff/     # new: the row mark and the list, with its confirmation
├── SharedCapacity/      # the mark's place on the user's row
├── DaysOffCalendar/     # the "Compare with my calendar…" link
└── CapacityFooter/      # a note that can be clicked
package.json             # two commands, one dependency; THIRD_PARTY_NOTICES.md
.specify/memory/constitution.md, specs/045 (SC-005), specs/006 (FR-001)   # edited in place
docs/architecture.md, docs/guide/privacy.md, docs/guide/people-and-capacity.md
```

Tests sit next to each module.

**Structure Decision**: `src/calendar/` is apart from `src/azdo/` so that the code that holds Azure DevOps tokens and the code that calls another host never meet.

**UI** (700 px; dark and light in stories):

| Component / screen                    | Path       | Reference                                 | States                                                                                                         |
| ------------------------------------- | ---------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| CalendarDaysOff (mark, list, confirm) | new design | canvas board, to approve first            | to add, several ranges, only in Azure DevOps, ignored, nothing to compare, locked, writing, conflict, not read |
| CapacityFooter note                   | variant    | its "edits not saved" link, in quiet grey | possible days off; calendar not read, with Retry and Connect again                                             |
| DaysOffCalendar link                  | variant    | today's popover                           | not connected (link), connected (no link), another person (no link)                                            |

## Decisions

- **`ical.js`** reads the file and expands repeats: no dependencies of its own, 78 KB minified, and it handled skipped and moved occurrences correctly in a trial. Its licence is MPL-2.0: used unmodified and listed in the notices. Rejected: `node-ical` (brings two more packages, about 1.8 MB); `rrule` (last released in 2023, and does not read files); our own parser.
- **Filter, then expand**: in the trial, reading 1,889 events took 0.14 s but expanding 36 endless daily events took 3.9 s. So only series that can give a day off (all-day, or marked out of office, in the series itself or in a moved occurrence) are expanded, up to 400 days ahead, and expansion stops with the read's 30 seconds, giving control back to the host between series. A test holds a 2,000-event file under 1 second.
- **Busy or free**: the standard `TRANSP` property. **Out of office**: Outlook's `X-MICROSOFT-CDO-BUSYSTATUS`, a public extension that any provider may write, so reading it is not provider code. It also marks tentative and free events, which are ignored. A moved occurrence is judged by its own marks.
- **Own download module, not the gateway**: the gateway adds the Azure DevOps credentials and builds Azure DevOps addresses. The new module has no access to `Auth`, follows redirects itself so that each one is checked to be `https`, and writes a log line with a fixed name in place of the address. Rejected: a "no credentials" option in the gateway, where one mistake would send a token elsewhere.
- **One secret, `romeo-azdo.calendar`**: link, dates, ignored days and times of the last read and try. Secret storage already tells the other windows of a change, so they share the dates with no file. Before a download the entry is read again; two windows starting in the same instant may both download, which is harmless. A failed automatic read counts as the day's read; Retry and Refresh do not wait.
- **The page compares**: it already has the capacities and the edits not yet answered, so a difference goes as soon as it is added. The host sends dates only, never the link.
- **Add is `copyDaysOff`**: one edit with a range per run of difference days. `toggleDaysOff` would send the user's whole list and could undo a change made meanwhile.
- **Who the user is**: `connection.ready.me`, turned into a key with the same `personKey` as the capacities. No key, or no entry in the release: nothing shows.
- **Connect in VS Code's own inputs**: a message (what is kept, where to find the ICS link), then a password input box as the access token has. No provider pick: it would look like a sign-in.
- **Signing out of Azure DevOps and clearing the cache leave the calendar connected**; only Disconnect removes it. The privacy guide says so.

## Data

```ts
/** The secret, as JSON. Dates are YYYY-MM-DD. */
interface CalendarConnection {
  link: string;
  days: string[];
  ignored: string[];
  /** Epoch ms of the last read that worked, and of the last try. */
  readAt: number;
  triedAt: number;
}

interface CalendarDifference {
  kind: "toAdd" | "onlyInAzureDevOps";
  start: string;
  end: string;
  /** The days to write: the range without its weekends. */
  days: string[];
  /** Where Add writes. */
  sprints: { teamId: string; sprintId: string }[];
}
```

## Messages

- host → page `calendar`: `{ connected: false, me? }` (`me` places the link on the user's own popover), or `{ connected: true, me, days, ignored, readAt, failed }`; sent when the page is ready, with `sharedData` and on every change.
- page → host `calendarConnect`, `calendarRetry`, `calendarIgnore { days }`, `calendarRestore { days }`. Add is the existing `writeShared`.
- commands `romeo-azdo.connectCalendar`, `romeo-azdo.disconnectCalendar` (shown while connected). No setting.

## Order of work

1. **Design** of CalendarDaysOff, approved by the owner. Blocks every UI task.
2. **Google piece**, on the owner's main computer: all four stories, complete and tested with a Google link.
3. **Outlook piece**, on another computer with a Microsoft 365 work account. It needs only the pushed branch: connect that calendar there (the secret does not travel), check the points below, add a made-up file in Outlook's shape, fix what differs, then update the spec's Assumptions and the guide. The feature can be merged without it; the guide then says Outlook is not tested.

Outlook, to find out: does the company allow a published link; is `X-MICROSOFT-CDO-BUSYSTATUS` in it, also at the "can view when I'm busy" level; do all-day events keep plain dates, or become midnight-to-midnight times; which names do time zones have; how late does a change appear.

## Checks

1. Not connected: open the Capacity planner; the request log has no calendar line and nothing about calendars shows.
2. Connect a Google link with a 3-day busy event over a weekend, a free event and a weekly event: only the busy working days show.
3. In two teams, Add a difference: the confirmation names both team sprints, both have the day in Azure DevOps, Undo removes both.
4. Ignore a difference, restart VS Code: still hidden; Restore shows it.
5. Turn the network off, Refresh: "Calendar not read since…", and no "Only in Azure DevOps".
6. Search the request log, settings and global storage for the link and an event title: nothing. Disconnect: the secret is gone.

## Complexity Tracking

| Violation                                                 | Why Needed                                       | Simpler Alternative Rejected Because                                                               |
| --------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| VII: a secret that goes to a host other than Azure DevOps | the calendar is published elsewhere              | a file the user exports by hand needs no secret, but is out of date the next day                   |
| 006/FR-001: a second module makes requests                | the gateway always adds Azure DevOps credentials | one module for both puts the token one mistake away from another host; the log rules stay the same |
