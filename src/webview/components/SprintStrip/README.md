# SprintStrip

The sprint at the top of the sidebar, above the tabs (010 story 1): its name, the days left, one segment per working day, and the teams it belongs to.

## Props

`name` (the iteration's own name); `days` (`past` | `today` | `left`, one per working day of the sprint's first team); `daysLeft`; `lastDay`; `urgent`; `ended?` (`{ nextStart? }`, already formatted); `teams`; `otherDates`; `tooltip` (one line per followed team); `skeleton?`.

## Rules

- The sprint is the current one with both dates that ends first among the followed teams. No such sprint: no strip.
- Status: "N days left", "1 day left", "Last day" on the last day, "Ended · next starts 16 Nov" or "Ended" once the finish date has passed (the sprint stays current until the next one starts). Never urgent once ended.
- `urgent` (≤ 2 days left) colours the status and the days still to come.
- Teams on one line, cut with "…"; "· M with other dates" when followed teams run other sprints. The tooltip lists every followed team with its sprint and dates.

## Behaviour

- Exposed as a group named "<name>, <status>" (FR-014); the segments are hidden from screen readers.
- `skeleton` while 003 loads: the same height, a soft pulse (none with reduced motion).
- High contrast: segments are outlined; past and today are filled.
