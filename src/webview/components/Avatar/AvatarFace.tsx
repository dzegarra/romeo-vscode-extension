import { forwardRef, useState, type HTMLAttributes } from "react";
import type { PersonKey } from "../../../core/avatars/descriptor";
import { useMyKey, usePhoto } from "../../avatars.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import type { Assignee } from "../types.ts";
import { Avatar as Root, AvatarFallback, AvatarImage } from "../ui/avatar/index.ts";
import s from "./Avatar.module.css";

export interface AvatarFaceProps extends HTMLAttributes<HTMLSpanElement> {
  /** "You", a display name, or undefined for unassigned. */
  name?: Assignee;
  size?: "xs" | "sm" | "md" | "lg";
  /** The person's key (016): with a photo, it is drawn over the initials; "You" takes the user's own key. */
  person?: PersonKey;
  /** No native tooltip: the person card says who it is. */
  untitled?: boolean;
}

/** Glyph size per avatar size (the person glyph of an unassigned or letterless avatar). */
const GLYPH = { xs: 9, sm: 10, md: 11, lg: 18 } as const;

export function initials(name: string): string {
  if (name === "You") return "Y";
  // Letters and digits only: punctuation is no initial. None at all: "" (the avatar draws a glyph).
  return name
    .replace(/^User /, "U ")
    .split(/\s+/)
    .map((p) => /[\p{L}\p{N}]/u.exec(p)?.[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * The lightness (%) of each hue, 30 degrees apart, so two people have the same colour or clearly different ones.
 * Yellow to cyan are darker: white initials keep a 4.5:1 contrast on every one.
 */
const LIGHTNESS = [45, 41, 30, 33, 34, 34, 33, 45, 45, 45, 45, 45] as const;

/** A person's colour, taken from the name, so they keep it everywhere (avatar, section); the accent for "You". */
export function avatarColour(name: string): string {
  if (name === "You") return "var(--accent)";
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) % 9973;
  const slot = hash % LIGHTNESS.length;
  return `hsl(${String((slot * 360) / LIGHTNESS.length)} 55% ${String(LIGHTNESS[slot])}%)`;
}

/**
 * The avatar itself, with no person card: the anchor of `Avatar` (which adds the card), and what the
 * card draws at `lg`. On baby-ui's `avatar`: the photo fades in over the initials, which stay if it fails.
 * It forwards its ref and the rest of its props, so a popover anchor can sit on it.
 */
export const AvatarFace = forwardRef<HTMLSpanElement, AvatarFaceProps>(function AvatarFace(
  { name, size = "md", person, untitled, ...rest },
  ref,
) {
  const me = name === "You";
  const myKey = useMyKey();
  const photo = usePhoto(me ? myKey : person);
  // Whether the photo has drawn: only then does it get its edge line and ring.
  const [loaded, setLoaded] = useState(false);
  if (!name || name === "Unassigned")
    return (
      <Root
        className={cx(s.root, s.none, s[size])}
        role="img"
        aria-label="Unassigned"
        title="Unassigned"
      >
        <Glyph name="user" size={GLYPH[size]} />
      </Root>
    );
  const letters = initials(name);
  return (
    <Root
      {...rest}
      ref={ref}
      className={cx(s.root, me && s.me, photo && s.holdsPhoto, photo && loaded && s.photo, s[size])}
      style={me ? undefined : { ["--avatar-colour" as string]: avatarColour(name) }}
      role="img"
      aria-label={me ? "Assigned to you" : `Assigned to ${name}`}
      title={untitled ? undefined : name}
    >
      <AvatarFallback className={s.letters}>
        {letters || <Glyph name="user" size={GLYPH[size]} />}
      </AvatarFallback>
      <AvatarImage
        className={s.img}
        {...(photo ? { src: photo } : {})}
        alt=""
        onLoadingStatusChange={(status) => setLoaded(status === "loaded")}
      />
    </Root>
  );
});
