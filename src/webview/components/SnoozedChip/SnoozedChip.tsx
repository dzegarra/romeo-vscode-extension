import type { CardSnoozed } from "../../../core/cards/models.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import s from "./SnoozedChip.module.css";

/** What the chip says to a screen reader: the count and each snoozed alert with its end. */
export function snoozedLabel(snoozed: readonly CardSnoozed[], noun: string): string {
  return `${snoozed.length} snoozed ${noun}: ${snoozed
    .map((z) => `${z.message}, ${z.until}`)
    .join("; ")}`;
}

/** The tooltip of a snoozed chip: each alert and when it comes back. */
export function SnoozedTip({ snoozed, noun }: { snoozed: readonly CardSnoozed[]; noun: string }) {
  return (
    <span className={s.snoozedTip}>
      <b>
        {snoozed.length} snoozed {noun}
      </b>
      {snoozed.map((z) => (
        <span key={`${z.message}:${z.until}`} className={s.snoozedTipRow}>
          <span>{z.message}</span>
          <span className={s.snoozedTipUntil}>{z.until}</span>
        </span>
      ))}
      <span className={s.snoozedTipFoot}>Right-click › Unsnooze team rule alerts</span>
    </span>
  );
}

/** 054: the "N snoozed" chip with its tooltip; `noun` is "team rule alerts" or "team rule warnings". */
export function SnoozedChip({ snoozed, noun }: { snoozed: readonly CardSnoozed[]; noun: string }) {
  return (
    <Hint text={<SnoozedTip snoozed={snoozed} noun={noun} />}>
      <span
        className={s.snoozedChip}
        tabIndex={0}
        role="group"
        aria-label={snoozedLabel(snoozed, noun)}
        data-snoozed=""
      >
        <Badge tone="snoozed" icon="bell-off">
          {snoozed.length} snoozed
        </Badge>
      </span>
    </Hint>
  );
}
