# Progress

A 4 px bar: done in `success`, in progress in the accent, the rest `track`.

## Props

`done`, `inProgress`, `total`, `label?`, `scope?` (`{ done, inProgress }` of a wider scope on the same scale: drawn as a faint layer behind the solid front share; `total` is then the scope's total).

## Behaviour

`role="progressbar"`, `aria-valuenow` = done. Grows to its value once on first show.
