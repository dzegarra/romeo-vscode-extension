import type { CSSProperties } from "react";
import { cx } from "../cx.ts";
import s from "./LoadMeter.module.css";

/** Work against available days of a person or a pool in one sprint. */
export interface LoadMeterModel {
  /** Days of the open items (in progress and not started). "Over" looks at these plus `done`. */
  planned: number;
  /** Days of the done items: green at the start of the bar and in the number. */
  done?: number;
  /** Part of `planned` in progress: blue after the green; the rest of `planned` is grey. */
  inProgress?: number;
  /** Days available: days off already taken out. */
  capacity: number;
  /** The whole sprint, days off left in: the scale of the bar; its days off are hatched at the end. */
  sprintCapacity?: number;
  /** No capacity data in Azure DevOps for this sprint: the days off are not known (the number is italic). */
  estimated?: boolean;
  /** Narrower than `FULL_METER_WIDTH`: only the days, centred; the days off go to the tooltip. */
  width?: number;
  /** Replaces the tooltip text. */
  tip?: string;
  /** Draws the bar without its number (too narrow); the hover still says it. */
  hideNumbers?: boolean;
  /** The unit written after the numbers: "d" (days, the default), "h" (hours), an estimate short ("pts") or "". One letter sticks to the number ("12h"); longer ones take a space ("12 pts"). */
  unit?: string;
  /** Marked over by another rule than the total (a person over in one activity). */
  over?: boolean;
  /** Nobody has hours for this work (an activity bar against 0): the empty track is outlined and the bar red. */
  noRoom?: boolean;
  /** By person (051/FR-005): the count is green (`fits`, total below the capacity) or orange (`full`, at it). Over wins. */
  tone?: "fits" | "full";
  /** A guide, not a limit (045/FR-022): never drawn over, whatever the load. */
  neverOver?: boolean;
  /**
   * A past sprint: capacity is not read for it. The planned amounts are the capacity: the bar is full, coloured only
   * by the states, never over, and the number is the total ("13", "52h").
   */
  past?: boolean;
  /** The person has days off in this sprint: the hover text and the beach emoji. */
  daysOff?: string;
  /**
   * 047: the meter is a hover target of the page's card (`data-tip="capacity"`, `data-key`): it keeps no `title` of its own (the
   * `aria-label` stays), and takes focus so the keyboard shows the card.
   */
  capacityKey?: string;
}

export interface LoadMeterProps {
  model: LoadMeterModel;
  /** The bar: `thin` 4 px (the board), `thick` 7 px (the drawer). */
  size?: "thin" | "thick";
}

/** Narrower than this (the drawer's rows) a meter shows only its days: no bar and no emoji. */
export const FULL_METER_WIDTH = 112;
/** A bar narrower than this shows no number (the board sets `hideNumbers`; the number stays in the hover). */
export const BARE_METER_WIDTH = 80;

const round1 = (value: number): string => String(Math.round(value * 10) / 10);
/** The unit after a number: "h" sticks ("12h"), a longer one is spaced ("12 pts"). */
export const unitSuffix = (unit: string): string => (unit.length > 1 ? ` ${unit}` : unit);
const percent = (value: number): string => `${String(value)}%`;

/** "6/8d". */
export const formatLoad = (planned: number, capacity: number, unit = "d"): string =>
  `${round1(planned)}/${round1(capacity)}${unitSuffix(unit)}`;

/** "2d done, 3d in progress, 1d not started, of 8d available": the parts there are, at least one. */
export function amountText(
  done: number,
  inProgress: number,
  notStarted: number,
  capacity: number,
  unit: string,
): string {
  const parts = [
    ...(done > 0 ? [`${round1(done)}${unitSuffix(unit)} done`] : []),
    ...(inProgress > 0 ? [`${round1(inProgress)}${unitSuffix(unit)} in progress`] : []),
  ];
  if (notStarted > 0 || !parts.length)
    parts.push(`${round1(notStarted)}${unitSuffix(unit)} not started`);
  return `${parts.join(", ")}, of ${round1(capacity)}${unitSuffix(unit)} available`;
}

/** What the hover says without a card: the parts against the days available, "over" and the estimate note. */
export function meterTip(model: LoadMeterModel): string {
  const { planned, done = 0, estimated = false, unit = "d" } = model;
  const past = model.past === true;
  const inProgress = Math.min(model.inProgress ?? 0, planned);
  const total = planned + done;
  const capacity = past ? total : model.capacity;
  const over = !past && model.neverOver !== true && (model.over === true || total > capacity);
  const pastTip = (): string => {
    const parts = [
      ...(done > 0 ? [`${round1(done)}${unitSuffix(unit)} done`] : []),
      ...(inProgress > 0 ? [`${round1(inProgress)}${unitSuffix(unit)} in progress`] : []),
      ...(planned - inProgress > 0 || total === 0
        ? [`${round1(planned - inProgress)}${unitSuffix(unit)} not started`]
        : []),
    ];
    return `${parts.join(", ")}: past sprint`;
  };
  return (
    model.tip ??
    (past
      ? pastTip()
      : `${amountText(done, inProgress, planned - inProgress, capacity, unit)}${
          over ? `: ${round1(total - capacity)}${unitSuffix(unit)} over` : ""
        }${estimated ? ". Days off are not known for this sprint" : ""}`)
  );
}
/**
 * Work against available days: a bar (done in green, in progress in blue, not started in grey) and "8/10d", done
 * included; the number is red when the total is over, green or orange by `tone`. Past the scale the parts share the whole bar. With
 * `sprintCapacity` the scale is the whole sprint and the days off are hatched after the days available.
 */
export function LoadMeter({ model, size = "thin" }: LoadMeterProps) {
  const { planned, done = 0, estimated = false, unit = "d" } = model;
  const past = model.past === true;
  const inProgress = Math.min(model.inProgress ?? 0, planned);
  const total = planned + done;
  // Past: the work is the capacity (no days off, nothing over, no estimate flag)
  const capacity = past ? total : model.capacity;
  const over = !past && model.neverOver !== true && (model.over === true || total > capacity);
  const tone =
    past || estimated || model.neverOver === true || model.noRoom === true || capacity <= 0
      ? undefined
      : model.tone;
  const scale = past ? total : Math.max(model.sprintCapacity ?? 0, capacity);
  // No capacity: any load is full.
  const ratio = capacity > 0 ? total / capacity : Number(total > 0);
  const base = Math.max(scale, total) || 1;
  const at = (days: number): number => Math.round((days / base) * 100);
  const doneFill = at(done);
  const progressFill = at(done + inProgress) - doneFill;
  const fill = at(total) - doneFill - progressFill;
  const offStart = at(capacity);
  const offFill = scale > capacity ? at(scale) - offStart : 0;
  const tip = meterTip(model);
  const compact = model.width !== undefined && model.width < FULL_METER_WIDTH;
  // The number does not fit (a narrow piece): the bar alone, the number stays in the hover.
  const bare = model.hideNumbers === true;
  const label = compact ? [tip, model.daysOff].filter(Boolean).join(". ") : tip;
  const style = model.width === undefined ? undefined : ({ width: model.width } as CSSProperties);
  return (
    <div
      className={cx(
        s.meter,
        s[size],
        compact && s.compact,
        over && s.over,
        !over && tone === "fits" && s.toneFits,
        !over && tone === "full" && s.toneFull,
        total === 0 && s.empty,
        estimated && !past && s.estimated,
        model.noRoom && !past && total > 0 && capacity <= 0 && s.zero,
      )}
      style={style}
      {...(model.capacityKey === undefined
        ? { title: label }
        : { "data-tip": "capacity", "data-key": model.capacityKey, tabIndex: 0 })}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(capacity, total)}
      aria-valuenow={total}
    >
      {!compact && (
        <span className={cx(s.track, ratio > 0.9 && s.full)}>
          {offFill > 0 && (
            <span className={s.away} style={{ left: percent(offStart), width: percent(offFill) }} />
          )}
          {doneFill > 0 && <span className={s.done} style={{ width: percent(doneFill) }} />}
          {progressFill > 0 && (
            <span
              className={s.progress}
              style={{ left: percent(doneFill), width: percent(progressFill) }}
            />
          )}
          <span
            className={s.fill}
            style={{ left: percent(doneFill + progressFill), width: percent(fill) }}
          />
        </span>
      )}
      {/* The numbers and the emoji say which days. */}
      {!bare && (
        <span className={s.numbers} title={compact ? undefined : model.daysOff}>
          <span className={s.text}>
            {past ? `${round1(total)}${unitSuffix(unit)}` : formatLoad(total, capacity, unit)}
          </span>
          {model.daysOff && !compact && !past && (
            <span className={s.off} role="img" aria-label={model.daysOff}>
              🏖️
            </span>
          )}
        </span>
      )}
    </div>
  );
}
