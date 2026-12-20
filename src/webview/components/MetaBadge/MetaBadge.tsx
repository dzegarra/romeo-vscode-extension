import { Badge } from "../Badge/Badge.tsx";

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
      <Badge
        size={size}
        tone={level === "1" ? "danger" : level === "2" ? "warning" : "neutral"}
        title={title ?? `Priority ${level}`}
      >
        P{level}
      </Badge>
    );
  }
  return (
    <Badge size={size} {...(title ? { title } : {})}>
      {tag}
    </Badge>
  );
}
