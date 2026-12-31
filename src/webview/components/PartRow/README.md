# PartRow

One part of a move or a split (041/FR-006 to FR-009): the original Epic or Feature and what stands for it in the target, on baby-ui's `combobox`.

## Props

`part` (the `PartLine` of `planRelease`), `original` (team field value and Related links), `type`, `plural` (the level's name), `targetName`, `chosen?` (the lead chose it), `onChoose(choice)`, `defaultOpen?`.

## Behaviour

- The trigger reads "Joins #id title", "New copy", "Moves itself" or, amber, "Choose what it joins".
- Under it: why it is suggested, or how many are equally good; nothing once the lead chose. A new copy has its title to edit ("Type a title." when empty).
- The list: what could be the part first (related, then same title), then the rest of the type, then "New copy" and, for the Epic being moved, "Moves itself". No search when the target has nothing of the type.
