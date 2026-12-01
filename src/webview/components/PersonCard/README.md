# PersonCard

The card of a person (018 FR-011) that opens on hover of any avatar: photo or initials at 44 px (`Avatar` `lg`), name, email with a "Copy email" button, then the lines the view holds. Built on `HoverPopover`; `Avatar` wraps itself in `PersonHover`, so every avatar in the three pages has it.

## Props

`PersonCard`: `card` (`PersonCardModel` of `core/cards/person.ts`: `name`, `email?`, `teams?`, `daysOff?`, `reviewer?`), `person?` (photo key), `pr?` (the number in "On PR 61"), `copied?` (stories). `Avatar` takes `card?`: `false` for an avatar inside a card, or `{ reviewer, pr }` from a PR card (`reviewerPart`).

## Rules

- Data: `usePerson(key, name)` asks the host once per person when the card opens (0 HTTP requests); the card shows the name at once and fills the rest when the host answers.
- Copy: `copyEmail` posts to the host (the webview has no clipboard). The button's name is "Copy email"; for 2 s after a press it shows a check and "Copied" (name "Email copied").
- Unknown means silent: no email leaves out the line and the button; no teams, no days off, no reviewer leave out their rows.
- Same delay, same rule as the other hover cards: none in a panel of 260 px or less. The trigger keeps its own click (an avatar in a button or link still clicks); clicks inside the card do not reach the card behind it.
