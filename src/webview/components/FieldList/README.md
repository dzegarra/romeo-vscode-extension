# FieldList

The "Details" box of the side column: a heading, the type's form groups (an uppercase subheading each, none for a plain list), one row per field, the label on the left and the value on the right, and a text button for the fields the form does not show.

## Props

`fields: { groups, more }` (`DetailsViewModel["fields"]` of `detailsProtocol.ts`); `expanded` and `onExpandedChange(expanded)`: the fold of "Show N more fields", controlled so the page keeps it in its webview state.

## Rules

Labels, group names and values come from the view model; code names none. One grid for all groups: the labels share a column and never wrap. A `person` value is an `Avatar` (sm), the name and its short date; a `date` value is its text; both show the full moment in a `Hint` tooltip. The button reads "Show N more fields" and, unfolded, "Show fewer fields" with a "Not on the form" group. With no groups and nothing more, nothing is drawn. Dark and light only.
