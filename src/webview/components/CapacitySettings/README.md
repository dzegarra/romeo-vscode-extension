# CapacitySettings

The dialog of the Capacity planner's settings (035/FR-020): how capacity is counted in one project. Reference: canvas board "035 Settings".

## Props

`project`, `requirementType` (the process's name for the requirement level, never "PBI"), `taskHoursAvailable`, `value` (`ProjectCapacity`), `estimateFields` (first = the role's own), `settingKey`, `velocitySummary`, `refusal` (the host's reason), `saving`, `activities`, `unmatched`, `skillValues(source, field)`, `onNeedSkillValues`, `onSave(value)`, `onCancel()`, `onOpenGuide(anchor)`.

## Rules

- 560 px dialog. Off is the default; Save stays off until something changes and the numbers are valid.
- Task hours: link to Microsoft's capacity docs; disabled with the reason and a guide link when the process lacks Activity or Remaining Work. Shows "Check each person's activities".
- `<requirementType> estimates`: estimate field, then velocity share (N sprints) or fixed ratio (units per ideal day x focus / hours per ideal day), with the quiet "Why hours?" link.
- Native radios, checkbox, select and number inputs, styled with tokens (no library component fits the CSS-module setup).
- Skill rules (`SkillRules.tsx`, estimates mode only): one ordered list for the project. Source (tag, tag prefix, area path, field, title pattern), a value with **Pick…** (known values, read by the host only while the picker opens; loading and read-failed states, typing still works), Activity ("Same name" by default), move up/down, remove. The count of items no rule matches uses the level's name. A rule with no value, no field or a bad pattern blocks Save; a Field rule whose field is gone gets a warning.
