import type { Ref } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";

export interface PeopleButtonProps {
  /** The people shown (hand-picked and by team), once each. Always drawn, 0 too. */
  count: number;
  /** The picker is open (`aria-expanded`, drawn pressed). */
  open?: boolean;
  disabled?: boolean;
  /** The id of the picker it opens. */
  controls?: string;
  onClick?: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** The button "People N ▾" that opens the people picker (015 US1); the old PeopleButton on our tokens. */
export function PeopleButton({
  count,
  open = false,
  disabled,
  controls,
  onClick,
  ref,
}: PeopleButtonProps) {
  return (
    <Button
      ref={ref}
      variant="secondary"
      haspopup="dialog"
      expanded={open}
      controls={open ? controls : undefined}
      ariaLabel={count > 0 ? `People, ${String(count)} chosen` : "People, nobody chosen"}
      title="Choose the people and teams to show"
      disabled={disabled}
      onClick={() => onClick?.()}
    >
      <span>People</span>
      <Badge tone="count" size="sm">
        {count}
      </Badge>
      <Glyph name="chevron-down" size={14} />
    </Button>
  );
}
