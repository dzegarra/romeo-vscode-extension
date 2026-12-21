# CapacitySettings

The dialog of the Capacity planner's settings (035/FR-020): how capacity is counted in one project. Reference: canvas board "035 Settings".

## Props

`project`, `requirementType` (the process's name for the requirement level, never "PBI"), `taskHoursAvailable`, `value` (`ProjectCapacity`), `estimateFields` (first = the role's own), `settingKey`, `velocitySummary`, `refusal` (the host's reason), `saving`, `activities`, `unmatched`, `ruleValues(source, field)`, `onNeedRuleValues`, `onSave(value)`, `onCancel()`, `onOpenGuide(anchor)`.

## Rules

- 520 px dialog in the form spacing of `Field`: padding 24, sections 28 apart, legend to first field 12, footer 24 below. Off is the default; Save stays off until something changes and the numbers are valid.
- Task hours: link to Microsoft's capacity docs; disabled with the reason and a guide link when the process lacks Activity or Remaining Work.
- `<requirementType> estimates`: estimate field, then velocity share (N sprints) or fixed ratio (a line "Units = hours" then ÷ hours in a working day, × units per full day of work, × % of the day spent on planned work; a live example from `ratioSteps`, or the reason a field is invalid, replaces it; the share is typed as a percent, 1–100, saved as a fraction), with the quiet "Why hours?" link.
- Native radios, checkbox, select and number inputs, styled with tokens (no library component fits the CSS-module setup).
- Activity rules (`ActivityRules.tsx`, estimates mode only): one ordered list for the project. Source (tag, tag prefix, area path, field, title pattern), a value with **Pick…** (known values, read by the host only while the picker opens; loading and read-failed states, typing still works), Activity ("Same name" by default), move up/down, remove. The count of items no rule matches uses the level's name. A rule with no value, no field or a bad pattern blocks Save; a Field rule whose field is gone gets a warning.
- Time (048, both modes): time unit Hours/Days, daily target (empty: 8 h / 1 d, shown as the placeholder; a typed target is kept on a unit switch). In days with Fixed ratio the "h in a working day" field is hidden (the saved hours are kept). Estimates: Unit name (max 20) and Short (max 6), placeholders from `defaultEstimateUnit` of the chosen field's display name; the wording of the section and the example follows the unit and the names. Saved through the same Save; the estimate list can hold any numeric field of the project (first = the role's own).
