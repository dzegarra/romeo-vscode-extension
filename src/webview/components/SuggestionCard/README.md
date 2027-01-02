# SuggestionCard

One suggestion of the Release planner (043, port of the old SuggestionCard): number, kind and title; selected, why, the options and what the chosen one writes.

## Props

`suggestion` (`Suggestion` of `core/planner/suggestions`), `selected`, `chosen` (option index), `lines` (the writes; none: "Reading…"), `refusal`, `changed`, `loads` (`{ name, before, after }` of `LoadMeter`, for a change of person), `locked`, `applying`, `appliedAt`, `onSelect`, `onOption(index)`, `onApply`, `onSecondary`, `onDismiss("notNow" | "wrong")`.

## Rules

- The head (number, kind, impact of the chosen option, title) is the button that selects.
- Selected: why, one radio per option, the writes under the chosen one (amber: a warning), Dismiss and Apply.
- Apply is off while reading, refused or locked ("Edit plan to apply"). With no option only Dismiss is offered.
- A `secondary` of the suggestion replaces Apply: "Open Split…" or "Move to another release…", off while locked.
- `changed`: a line says the writes are not the ones listed before.
- Applied: dashed, titled by the applied option, with the time; no actions.

## Behaviour

An article named "Suggestion N". Enter or Space on the head selects; arrows move between options; Escape closes the Dismiss menu only.
