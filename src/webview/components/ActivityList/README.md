# ActivityList

The body of the Activity section of the details panel (012): kind chips, the work item's dated events, year marks and "Show all". The section heading ("Activity", "14 events") belongs to the page.

## Props

`activity`: `ActivityModel` (events newest first with `dateText`, `day`, `year`, `kind`, `group`, `who?`, `text`, `state?`, `result?`, `vote?`, `link?`; `kinds` with label and count; `spansYears`; `state`: `notLoaded`, `loading` or `ready`). `selectedKind?` / `onSelectKind?` (`"all"` or an `ActivityKind`) and `showAll?` / `onShowAll?`: when given, the page keeps them across renders; without them the component keeps its own (All, five). `onOpenLink(url)`: a click on the text of an event that has a `link`.

## Rules

- Chips: "All" with the total, then one per kind with its count; the chosen one is pressed (`aria-pressed`). A single choice, so it is not `FilterChip` (a shown/hidden toggle).
- Rows are a grid of date (104 px), icon (20 px) and text. The date shows its day of the week in a tooltip (`Hint`, dotted underline on hover and focus). The text is **who** and what happened.
- Icons: a state change is the new state's ring (`StateMarker` `ringOnly`); a PR created or completed is a merge glyph in `--link`; a push a commit glyph, muted; CI passed a check circle in `--success`, failed a cross circle in `--danger`, any other result a muted circle; votes: approved a check circle `--success`, approved with suggestions a check circle `--success`, waiting for the author a clock `--warning`, rejected a cross circle `--danger`, a reset vote is left out (owner, 2026-11-27).
- The first five events are shown, then a "Show all n" link button (n is the events of the chosen kind). It disappears once pressed.
- Year marks (the year and a hairline) sit between two consecutive shown events of different years, only when `spansYears`.
- The pure part (kind filter, five or all, year marks) is `activityRows` in `activityRows.ts`.

## States

- **Loading** and **notLoaded** (the page reads the activity when the section is seen): three skeleton rows, `aria-busy`.
- **Empty**: "No state changes, pull requests or CI runs yet."
- **Ready**: chips and list.
