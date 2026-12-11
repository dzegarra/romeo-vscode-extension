# SharedCapacity

The Members capacity view of the Capacity planner (045 T010, FR-001–FR-007, FR-015, FR-016, FR-020): the third value of the view switch (By team | By person | Members capacity). Reference: the approved board "Capacity planner · Members capacity (045)". `planner/sharedBoard.ts` builds its model from the host's `sharedData` and the lead's period edits with the pure functions of `core/planner/people/`; the component only draws it.

## Props

`state` (`ready` | `reading` | `empty` | `error`), `model` (`SharedModel`, `model.ts`), `error?`, `onRetry?`, `onSave?(personId, edit)` (a `PeriodEdit`: add, change or remove), `renderDaysOff?(person)` and `onOpenDaysOff?(personId)` (the days-off range rows of an opened person: T012), `initialOpen?` and `initialSelection?` (stories).

## Rules

- Axis: `PlannerAxis` (one ruler per cadence, months row, today chip and line), from the current sprint to the last sprint the host sends; a dashed line after the release's last day; the days before today are dimmed. 80 px a week.
- A person is a row: avatar, name, a line ("8 h/day", "Team A only", "no history"), team badges. Hours per day are blocks under the sprints: the height is the total of all activities, the number is on top, a change of hours is a step, a thin strip in the teams' colours shows their parts. In Azure DevOps solid; proposed dashed; edited, not applied: accent.
- Holes (amber, dashed): "no hours · <sprint names>", or "no hours planned in <release> · select sprints to add hours" when nothing is planned at all. Days off are hatched; one team only: amber label.
- A row opens (click on the name) into one sub-row per activity with hours, "N more activities: no hours", and "<Team> gets": what each team sprint is given; an average over days with different hours is dashed "2.5 avg", its tooltip says the days.
- Selecting: a press on a person's cells, or a drag across sprints; the edges snap to the sprint starts and ends of the person's teams (`selectionOf`) and can be dragged by their handles. The editor names the sprints and the other teams' part, one hours field per activity (empty: none), Cancel / Save (Esc cancels, Enter saves). When the selection starts where a period starts, the editor reads "Change period" and has "Remove period" (its days take the period before). Hours are typed, no percentage. Save calls `onSave`; nothing is written before Apply.
- Library check: baby-ui's Number Input is a Tailwind component and no webview component uses Tailwind, and no library has a sprint-snapping selection or hour blocks: the field is a plain input styled like `EstimateCard`'s (its `parseEstimate` is reused) and the editor card is built here. Tooltip: `Hint`; badges, avatar, buttons are the in-house ones.

## Behaviour

Pointer selection only (the editor opens on release); the rows scroll sideways with the name column fixed. The model's positions are days; the component turns them into pixels with `dayX`.
