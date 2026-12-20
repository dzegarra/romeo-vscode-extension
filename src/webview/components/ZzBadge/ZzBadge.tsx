import { Badge } from "../Badge/Badge.tsx";

export interface ZzBadgeProps {
  /** "zZ 3d". */
  text: string;
  /** "No change for 3 working days". */
  title?: string;
}

/** An in-progress item with no change for days (FR-012): a Badge on the warning tone, 16 px. */
export function ZzBadge({ text, title }: ZzBadgeProps) {
  return (
    <Badge tone="warning" size="sm" {...(title ? { title } : {})}>
      {text}
    </Badge>
  );
}
