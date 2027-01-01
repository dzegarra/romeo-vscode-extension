import type { FindBadge } from "../../../core/find/query.ts";
import { PLAN_BADGE_INFO, PlanBadge } from "../PlanBadge/PlanBadge.tsx";
import s from "./BadgeMark.module.css";

/** What a value row says after its badge: a few words. */
export const BADGE_WORDS: Readonly<Record<FindBadge, string>> = {
  late: PLAN_BADGE_INFO.late.short,
  sprint: PLAN_BADGE_INFO.sprint.short,
  same: "predecessor, same sprint",
  noSprint: "not planned yet",
};

/** What a badge draws, as text. */
export const badgeName = (badge: FindBadge): string =>
  badge === "noSprint" ? "No sprint" : PLAN_BADGE_INFO[badge].label;

/** A badge of the Badges filter: a card's badge, or the dashed "No sprint". */
export function BadgeMark({ badge }: { badge: FindBadge }) {
  return badge === "noSprint" ? (
    <span className={s.noSprint}>No sprint</span>
  ) : (
    <PlanBadge kind={badge} tip={false} />
  );
}
