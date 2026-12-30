# TextField

`TextField`, `TextareaField`, `SearchField`, `NumberField`, `DateField` over baby-ui `input`, `textarea`, `search-input`, `number-input` and `date-picker` (installed untouched), inside a `Field` (057 FR-003, board "Catalogue · Forms").

## Props

All: `label`, `hint?`, `error?`, `disabled?`, `compact?` (24 px for toolbars; default 32 px), `hideLabel?`, `id?`, `className?`. `TextField`, `TextareaField`: native attributes and `readOnly`. `TextField` also `keepField?` (a hidden-label field keeps its box with no message, so one that appears does not remount the input and lose the focus). `DateField` (slug `date-picker`): `value` (`Date | null`), `onValueChange`, `min?`, `max?`, `locale?`. `SearchField`: `value`, `onValueChange`, `placeholder?`, `shortcut?`. `NumberField`: `value`, `onValueChange`, `min?`, `max?`, `step?`, `prefix?`, `suffix?`.

## Rules

Kit `sm` size (32 px); `compact` sets h-6 on the kit's className. Input text 13/18 via the wrapper className. One focus look plus the error look (danger edge and message). Read-only shows a dimmed fill.
