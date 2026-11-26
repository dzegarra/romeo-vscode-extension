# FieldList

The "Details" box of the side column: a heading and one row per field, the label on the left and the value on the right.

## Props

`fields: { label, value }[]` (`DetailsViewModel["fields"]` of `detailsProtocol.ts`).

## Rules

Labels and values come from the view model; code names none. The labels share one column and never wrap; a long value (an area path) folds anywhere. With no fields nothing is drawn. Dark and light only.
