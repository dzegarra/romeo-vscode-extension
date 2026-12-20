import type { PlanBadgeName } from "../../plannerProtocol.ts";
import { Badge, type BadgeTone } from "../Badge/Badge.tsx";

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

const TONE: Record<"error" | "warn" | "soft", BadgeTone> = {
  error: "danger",
  warn: "warning",
  soft: "outline",
};

/** A badge of a card: warnings amber, errors red, hints faint. */
export function PlanBadge({ kind, tip }: PlanBadgeProps) {
  const info = PLAN_BADGE_INFO[kind];
  const text = tip === false ? undefined : (tip ?? info.tip);
  return (
    <Badge
      size="sm"
      tone={TONE[info.level]}
      data-badge={kind}
      title={text}
      aria-label={info.tip}
      role="img"
    >
      {info.label}
    </Badge>
  );
}
