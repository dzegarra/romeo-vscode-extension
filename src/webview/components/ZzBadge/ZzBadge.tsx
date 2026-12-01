import { Badge } from "../Badge/Badge.tsx";

export interface ZzBadgeProps {
  /** "zZ 3d". */
  text: string;
  /** "No change for 3 working days". */
  title?: string;
}

/** An in-progress item with no change for days (FR-012): a variant of Badge on the warning tint. */
export function ZzBadge({ text, title }: ZzBadgeProps) {
  return (
    <Badge tone="warning" {...(title ? { title } : {})}>
      {text}
    </Badge>
  );
}
