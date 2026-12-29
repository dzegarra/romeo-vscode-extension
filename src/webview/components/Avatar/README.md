# Avatar

A person as initials on a colour taken from their name.

## Props

`name`: "You", a display name, or nothing for unassigned; `size`: `xs` (16, compact timeline rows only) | `sm` (20) | `md` (22, the default: cards, the person section, the people picker) | `lg` (44, the person card only, via `AvatarFace`); the sizes are `--avatar-xs`, `--avatar-sm`, `--avatar-md`, `--avatar-lg`. Initials are 8 / 9 / 10 / 16 px, the person glyph 9 / 10 / 11 / 18 px; `card`: `false` turns the hover person card off, `{ reviewer, pr }` adds a reviewer's vote and role to it; `person`: the person's key, for a photo.

## Rules

"You" uses the accent. Unassigned is a ring with a person glyph. The name is the tooltip and the accessible name ("Assigned to User 2"). A photo (`usePhoto`; "You" takes `useMyKey()`) is an `img` with `alt=""` over the initials in the same box, with a 1 px inset edge line; "You" gets an inset accent ring (`--ring-width`). A failed image is hidden and the initials show.

`Avatar` opens the PersonCard on hover (`PersonCard/`); `AvatarFace` is the same avatar without the card, and the only one that offers `lg`.

Library check: `AvatarFace` is baby-ui `avatar` (`Avatar`, `AvatarImage`, `AvatarFallback`; slug `avatar`) styled through classNames: the initials are the fallback, shown while the photo loads and kept if it fails (the kit hides a failed image and does not retry the same one); the photo fades in. Sizes, the colour of the name (`avatarColour`, also the colour of a person's section on the boards), the ring and the glyphs are ours (`Avatar.module.css`, tokens only).
