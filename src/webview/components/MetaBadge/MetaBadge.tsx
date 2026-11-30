import { cx } from "../cx.ts";
import s from "./MetaBadge.module.css";

export type MetaBadgeProps = {
  /** As high as a RefBadge: `md` 20 px, `sm` 16 px. */
  size?: "sm" | "md";
  title?: string;
} & ({ tag: string; priority?: never } | { priority: string | number; tag?: never });

/** A badge under the title of a work item: a tag, or the priority (P1 red, P2 amber, the rest grey). */
export function MetaBadge({ tag, priority, size = "md", title }: MetaBadgeProps) {
  if (priority !== undefined) {
    const level = String(priority);
    return (
      <span
        className={cx(s.root, s[size], level === "1" && s.p1, level === "2" && s.p2)}
        title={title ?? `Priority ${level}`}
      >
        P{level}
      </span>
    );
  }
  return (
    <span className={cx(s.root, s[size])} title={title}>
      {tag}
    </span>
  );
}
