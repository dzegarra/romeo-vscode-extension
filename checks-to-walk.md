# Checks still to walk: specs 024, 032, 033, 034, 037, 045

Test org, F5 (Extension Development Host). Tags like `032-3` = spec 032, plan Check 3.
Tick `[x]` what passes; for a failure leave it unticked and write a few words under it.
Keep the request log and measuring (037) on.

## G. CI (024)

- [ ] 024-2 Green run: "Fixed by run …" for 10 min; item and badge clear.
      I'll test this later, once the CI fails.

## H. Release planner, Scrum project (032, 033, 034, 037)

Teams A, B (2 weeks), C (3 weeks).

- [ ] 032-1 Two header rows; C's PBI spans its sprint.
- [ ] 032-2 Cross-cadence predecessor ending after its successor starts: red arrow, `late` badge.
- [ ] 032-3 Locked: no drag. Edit plan, drag C's PBI to the next sprint: dialog lists Proposed Tasks; Iteration changed in ADO.
- [ ] 032-4 Changes → Undo: back; change the PBI in the web UI, Undo again: conflict line.
- [ ] 032-5 Drop on a gap or projected sprint: refused with reason, nothing written.
- [ ] 032-SC-006 Warm reload: no work item read in full (request count).
- [ ] 033-1 Drag a Feature (Team C) one sprint right: Proposed PBIs and Tasks move, started one stays; Undo puts all back.
- [ ] 033-2 `dateFields` set: bar counts mismatches; Sync dates writes; Cancel midway → undoable partial group. Empty: no bar, no date lines.
- [ ] 033-3 Drop a Team A PBI on a Feature in Team C's lane: parent, area, sprint are C's; open Tasks follow; Undo restores parent.
- [ ] 033-4 Pick an A PBI and a C PBI, drop on a day in both teams' sprints: both land; on a gap of C: refused, nothing written.
- [ ] 034-1 Drag a link A-PBI → earlier C-PBI: "#A first, then #B" red; pick "#B first, then #A": blue arrow; both items show it in ADO; Undo removes it.
- [ ] 034-2 Generic links on: Related line → "Make it a dependency…": earlier-sprint order first; one revision on one item.
- [ ] 034-3 A → B → C: C → A off with "cycle"; A → B again off with "already linked".
- [ ] 034-4 Dependency → "Make it a duplicate link…": arrow goes, B "Duplicate Of" A; Undo restores the dependency.
- [ ] 034-5 Delete a link, change it in the web UI, Undo: conflict line, nothing written.
- [ ] 037-3 500 items: scroll to the end, Home/End, drag a card; arrows to off-screen items point right.

## I. Release planner, other processes (032, 033, 034)

For each of Basic, Agile, CMMI and the inherited project:

- [ ] 032-6 Opens with no error (Basic: Epics → Issues, no group level; Agile/CMMI: no Bug cards; inherited: Options > Levels Initiatives → Epics).
- [ ] 033-5 Feature drag and parent drop work with their level names.
- [ ] 034-6 Add, convert, delete and undo a link work the same.

## J. Docs

- [ ] 037-6 The new guide (usage and limits) and the changed guides read right against the built extension.

## I. Shared capacity (045)

Plan Checks in specs/045-shared-capacity/plan.md. Members capacity view, Capacity planner. When all pass, tick T021 there.

- [ ] 045-1 Scrum, Juan in teams A and B (same cadence). Open Juan: in A · Sprint 1 type Development 4, Documentation 1; drag the boundary to 3 / 2; wheel up on Development: 3.5. The header shows the stacked day bars. Apply: the preview lists exactly those edits; confirm; the A Capacity tab in ADO shows Development 3.5, Documentation 2. Apply again: Up to date. Changes → Undo: ADO is back to the old values.
- [ ] 045-2 Teams A (2 weeks) and C (3 weeks), Juan in both: the header bar of each day adds the sprints covering it. Add a day off in Team A only: that day's total drops by A's part only.
- [ ] 045-3 Juan in A, B, C with overlapping sprints, C without Development. Ctrl+wheel on Development on a day all three cover: A and B +0.5, C skipped (reason shown). Ctrl+drag with one target at 0.5 h: stops there. Set `romeo-azdo.planner.repeatModifier` to alt: Ctrl+wheel no longer repeats; Alt+wheel does.
- [ ] 045-4 Juan off Dec 22 – Jan 6, entered once (drag on the row, then the calendar): each crossed sprint of A and C lists its part; removing it removes every part. A day off in Team A only: warned on the row, copied to the others by Apply.
- [ ] 045-5 After the preview, change Juan's Development on B's Capacity tab in the web UI; confirm: B is a conflict (Take / Keep offered), A is written. Set `romeo-azdo.planner.dailyTarget` to 9: the line and colours move. Type a 32 h day: the bar is cut and shows the total.
- [ ] 045-6 Juan in A's Sprint 2 only: B's Sprint 2 reads "1 person"; its popup lists Juan under not taking part. Add "this sprint only": an empty bar in B's lane. Leave B from Sprint 4: entries gone. A Team B Task assigned to Rosa (no planner team): card marked, header counts it.
- [ ] 045-7 Agile, CMMI (Discipline), Basic and the inherited project with a custom activity: the view lists the process's activities in their colours (no Activity role: the unassigned activity only); typing and Apply work.
