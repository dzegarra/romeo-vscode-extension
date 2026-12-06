# LinkCard

The card of a new link in the Release planner (034, port of the old LinkCard): which kind of link to make between two dropped cards.

## Props

`from`, `to` (the ends), `offers` (`KindOffer[]` of `linkOffers`: the five kinds), `ends` (id to `{type, title, sprint?, team?, parent?}` for the tooltips; a missing end is "not loaded"), `writing`, `error`, `onChoose(link)`, `onCancel()`.

## Rules

- Sections Dependency (both directions), Generic (Related link), Duplicate (both directions). The page places the card; it fills the width it is given.
- A `late` dependency is red with a line "#A is planned later than #B." and can still be chosen. An `off` kind (`already`, `cycle`) is disabled with its reason below it; the other kinds stay.
- Each id has a native tooltip: type and title, sprint and team, Feature; "not loaded" when the item is not in the plan.
- `writing` turns every kind off and says so; `error` shows the refusal in red (role alert). Cancel is a ghost button.
