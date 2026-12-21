# Field

Label, control, hint and error in baby-ui spacing (057 FR-003, board "Catalogue · Forms"). Wraps baby-ui `field` (`components/ui/field`), plus `checkbox`, `radio-group` and `switch` as `CheckboxField`, `RadioField`, `SwitchField` (`ChoiceFields.tsx`). The kit parts are installed untouched.

## Props

`Field`: `label`, `id` (the control's id), `hint?`, `error?`, `disabled?`, `children`; `size?` (`sm` in popovers); `FieldGroup`: fields 28 px apart, 10 with `size="sm"`. `SwitchField` takes `size` too. `CheckboxField`, `SwitchField`: `label`, `hint?`, `error?`, `disabled?`, `checked`, `onCheckedChange`. `RadioField`: `label`, `options` (`value`, `label`, `hint?`, `disabled?`), `value`, `onValueChange`, `hint?`, `error?`, `disabled?`.

## Rules

Forms and dialogs: label to control 8, control to hint 8, field to field 28. Popovers (`size="sm"`): 6 inside a field, 10 between fields. Labels, hints and errors use TYPE `meta` (12/16, the kit's `text-xs`). Checkbox and radio 16 px, switch 20 x 36. An `error` adds the danger edge and the message under the control (`aria-invalid`, `aria-describedby`). Use `fieldIds` / `useFieldId` to wire a control of your own.
