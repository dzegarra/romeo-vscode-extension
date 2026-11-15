# SearchBox

The search of the Work tab (010 story 4): it finds cards by id, title or linked branch name, case-insensitive.

## Props

`value`; `placeholders?` (examples of what to type, shown in turn while the box is empty; none by default); `noMatch?`; `focused?`; `onChange(text)`.

## Rules

- The host filters, so the counts and the list agree; the page posts the text debounced by 150 ms.
- Groups and sections left with no card are not drawn (FR-010).
- The hints are examples to type, with no "Search" in front: the host takes them from the user's list, so they are real in every process: a card's id ("#41"), another card's title, a linked branch ("feature/16-store-cards"). A kind the list lacks is left out, never made up; an empty list has no hint.
- `noMatch` says "No card matches “…”." under the box, instead of an empty list with no reason.

## Behaviour

- While the box is empty, the hint changes every 3 s: it slides up and fades (250 ms), after Aceternity's "Placeholders And Vanish Input" (without the vanish: this search filters as it is typed and has no submit). It pauses while the page is hidden. With reduced motion the first hint stays.
- The hints are decorative (`aria-hidden`): screen readers hear the field's name, which says what it searches.

- A labelled search field ("Search work items by id, title or branch"); the no-match note is its description and a status message.
- Escape or the × button clears it. The × is a real button with its own name.
- High contrast: the box is outlined.
