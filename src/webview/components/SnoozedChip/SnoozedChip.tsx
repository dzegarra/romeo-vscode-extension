import type { CardSnoozed } from "../../../core/cards/models.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Hint } from "../Tooltip/Hint.tsx";

/** What the chip says to a screen reader: the count and each snoozed alert with its end. */
export function snoozedLabel(snoozed: readonly CardSnoozed[], noun: string): string {
  return `${snoozed.length} snoozed ${noun}: ${snoozed
    .map((z) => `${z.message}, ${z.until}`)
    .join("; ")}`;
}

/** The tooltip of a snoozed chip: each alert and when it comes back. */
export function SnoozedTip({ snoozed, noun }: { snoozed: readonly CardSnoozed[]; noun: string }) {
  return (
    <span className="flex flex-col gap-1.5">
      <b>
        {snoozed.length} snoozed {noun}
      </b>
      {snoozed.map((z) => (
        <span key={`${z.message}:${z.until}`} className="flex flex-col">
          <span>{z.message}</span>
          <span className="text-caption text-fg-muted">{z.until}</span>
        </span>
      ))}
      <span className="border-t border-hairline pt-1.5 text-caption text-fg-muted">
        Right-click › Unsnooze team rule alerts
      </span>
    </span>
  );
}

/** 054: the "N snoozed" chip with its tooltip; `noun` is "team rule alerts" or "team rule warnings". */
export function SnoozedChip({ snoozed, noun }: { snoozed: readonly CardSnoozed[]; noun: string }) {
  return (
    <Hint text={<SnoozedTip snoozed={snoozed} noun={noun} />}>
      <Badge
        tone="outline"
        size="sm"
        icon="bell-off"
        tabIndex={0}
        role="group"
        aria-label={snoozedLabel(snoozed, noun)}
        data-snoozed=""
        className="self-start outline-offset-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
      >
        {snoozed.length} snoozed
      </Badge>
    </Hint>
  );
}
