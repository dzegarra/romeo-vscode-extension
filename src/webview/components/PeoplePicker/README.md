# PeoplePicker

The people of the Whole team view (015 US1): the "People N ▾" button and its picker, both on `PickerPopover`. The old PeoplePicker, generalized with a Teams list; generic, so the Track board can reuse it.

## Props

`picker` (`PeoplePicker` of `core/timeline/types`: `count`, `teams` with `id`, `name`, `projectId`, `ticked`, `state`, `members?`, `people` with `id`, `name`, `uniqueName?`, `chosen`, `via?`, and `state?`: `loading` or `failed`); `open`; `compact?` (a 24 px button); `onOpenChange?`; `onTogglePerson?(person)`; `onToggleTeam?(team)`; `onClear?`; `onRetry?`; `disabled?`; `clearLabel?` (default "Clear"); `clearDisabled?` (default: nothing chosen); `emptyText?` (default "Nobody to choose: your teams have no members.").

## Rules

- The popup of `PickerPopover` (one width, one height, under the button, left-aligned with it); the lists scroll, the filter stays. The button is 32 px, or 24 px with `compact`.
- Top: a filter box (every typed word must be in the name or sign-in name; matches are marked) and the link button Clear (disabled while nothing is chosen).
- Teams (group title in mono caps): rows with a checkbox, a users tile, the name and "N members" (or "reading…", "unreadable"). Ticking one follows its members.
- People: the chosen first, a hairline, then the candidates by name. Rows: checkbox, Avatar, name (600 13), the sign-in name before the "@". A person who comes through a ticked team is ticked and locked, with "via <team>" in place of the sign-in name. The user is never listed.
- States: teams or members loading (skeleton rows, `aria-busy`); failed ("Your teams could not be read." with Retry; the chosen people stay); no match ("No team or person matches "…""); nobody to choose.
- Text of teams and people is data: it is drawn as text, never as markup.

## Behaviour

The button has `aria-haspopup="dialog"` and `aria-expanded`; the panel is a dialog named "People". When it opens the filter has the focus; Escape closes it and the focus goes back to the button; a click outside closes it. Ticks save at once: there is no confirm button. The parent owns `open` and the choice.
