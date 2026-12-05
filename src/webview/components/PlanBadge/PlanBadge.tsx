import type { PlanBadgeName } from "../../plannerProtocol.ts";
import { cx } from "../cx.ts";
import s from "./PlanBadge.module.css";

export interface PlanBadgeProps {
  kind: PlanBadgeName;
  /** The tooltip; the meaning of the badge by default. `false`: none (a hover card says it). */
  tip?: string | false;
}

/** What each badge draws, says in full and in a few words (for a list). */
export const PLAN_BADGE_INFO: Readonly<
  Record<
    PlanBadgeName,
    { label: string; tip: string; short: string; level: "error" | "warn" | "soft" }
  >
> = {
  late: {
    label: "LATE",
    tip: "A predecessor is planned in a later sprint",
    short: "predecessor planned later",
    level: "error",
  },
  same: {
    label: "=",
    tip: "A predecessor is in the same sprint (allowed when both fit)",
    short: "predecessor in the same sprint",
    level: "soft",
  },
  sprint: {
    label: "SPR?",
    tip: "Its sprint is not a sprint of its team: Azure DevOps shows it in no sprint plan",
    short: "sprint not of its team",
    level: "warn",
  },
};

/** A badge of a card: warnings are neutral, errors red, hints faint. */
export function PlanBadge({ kind, tip }: PlanBadgeProps) {
  const info = PLAN_BADGE_INFO[kind];
  const text = tip === false ? undefined : (tip ?? info.tip);
  return (
    <span
      className={cx(s.badge, s[info.level])}
      data-badge={kind}
      title={text}
      aria-label={info.tip}
      role="img"
    >
      {info.label}
    </span>
  );
}
