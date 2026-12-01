import { forwardRef, useState, type HTMLAttributes } from "react";
import type { PersonKey } from "../../../core/avatars/descriptor";
import { useMyKey, usePhoto } from "../../avatars.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import type { Assignee } from "../types.ts";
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

/** A hue taken from the name, so a person keeps their colour everywhere. */
export function hueOf(name: string): number {
  let sum = 0;
  for (const ch of name) sum += ch.codePointAt(0) ?? 0;
  return (sum * 47) % 360;
}

/**
 * The avatar itself, with no person card: the anchor of `Avatar` (which adds the card), and what the
 * card draws at `lg`. It forwards its ref and the rest of its props, so a Radix anchor can sit on it.
 */
export const AvatarFace = forwardRef<HTMLSpanElement, AvatarFaceProps>(function AvatarFace(
  { name, size = "md", person, untitled, ...rest },
  ref,
) {
  const me = name === "You";
  const myKey = useMyKey();
  const photo = usePhoto(me ? myKey : person);
  // The photo that failed to draw: a later, different one is tried again.
  const [failed, setFailed] = useState<string>();
  const shown = photo !== undefined && photo !== failed ? photo : undefined;
  if (!name || name === "Unassigned")
    return (
      <span
        className={cx(s.root, s.none, s[size])}
        role="img"
        aria-label="Unassigned"
        title="Unassigned"
      >
        <Glyph name="user" size={GLYPH[size]} />
      </span>
    );
  return (
    <span
      {...rest}
      ref={ref}
      className={cx(s.root, me && s.me, shown && s.photo, s[size])}
      style={me ? undefined : { ["--h" as string]: hueOf(name) }}
      role="img"
      aria-label={me ? "Assigned to you" : `Assigned to ${name}`}
      title={untitled ? undefined : name}
    >
      {initials(name) ? (
        <span className={s.letters}>{initials(name)}</span>
      ) : (
        <Glyph name="user" size={GLYPH[size]} />
      )}
      {shown && <img className={s.img} src={shown} alt="" onError={() => setFailed(shown)} />}
    </span>
  );
});
