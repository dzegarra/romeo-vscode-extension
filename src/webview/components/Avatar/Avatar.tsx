import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import type { Assignee } from "../types.ts";
import s from "./Avatar.module.css";

export interface AvatarProps {
  /** "You", a display name, or undefined for unassigned. */
  name?: Assignee;
  size?: "sm" | "md";
}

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

export function Avatar({ name, size = "md" }: AvatarProps) {
  if (!name || name === "Unassigned")
    return (
      <span
        className={cx(s.root, s.none, s[size])}
        role="img"
        aria-label="Unassigned"
        title="Unassigned"
      >
        <Glyph name="user" size={9} />
      </span>
    );
  const me = name === "You";
  return (
    <span
      className={cx(s.root, me && s.me, s[size])}
      style={me ? undefined : { ["--h" as string]: hueOf(name) }}
      role="img"
      aria-label={me ? "Assigned to you" : `Assigned to ${name}`}
      title={name}
    >
      {initials(name) ? (
        <span className={s.letters}>{initials(name)}</span>
      ) : (
        <Glyph name="user" size={9} />
      )}
    </span>
  );
}
