# Progress

A 4 px bar: done in `success`, in progress in the accent, the rest `track`.

## Props

`done`, `inProgress`, `total`, `label?`, `scope?` (`{ done, inProgress }` of a wider scope on the same scale: drawn as a faint layer behind the solid front share; `total` is then the scope's total). The same four layers are always drawn, so a change of scope tweens; without a scope the faint two are invisible (opacity 0) and the fill is the lone 70 % accent.

## Behaviour

`role="progressbar"`, `aria-valuenow` = done. Grows to its value once on first show.
