# Avatar

A person as initials on a colour taken from their name.

## Props

`name`: "You", a display name, or nothing for unassigned; `size`: `sm` (16) | `md` (18); `person`: the person's key, for a photo.

## Rules

"You" uses the accent. Unassigned is a ring with a person glyph. The name is the tooltip and the accessible name ("Assigned to User 2"). A photo (`usePhoto`; "You" takes `useMyKey()`) is an `img` with `alt=""` over the initials in the same box, with a 1 px inset edge line; "You" gets an inset accent ring (`--ring-width`). A failed image is removed and the initials show.
