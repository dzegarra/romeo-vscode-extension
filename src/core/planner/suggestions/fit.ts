// The Release fit cards (043/FR-009): one per open Feature with open PBIs or Bugs in a sprint that finishes after the
// day work must end by. No option: "Open Split…" (041) when something is not started, else only Dismiss. Pure; no
// process, type or state name (I). No day, a past one, or a sprint with no days of its own gives no card (II).
import type { PlannerItem } from "../items";
import { shortDay } from "../sync";
import { named, sprintName } from "./dependency";
import type { Found, FinderContext } from "./find";

export function fitSuggestions(context: FinderContext): Found[] {
  const end = context.workEndsBy;
  if (end === undefined || end < context.today) return [];
  // `to` is the day after the sprint's last one.
  const endsLate = (item: PlannerItem): boolean =>
    !item.outside && item.open && !item.wholeRelease && item.to !== undefined && item.to - 1 > end;

  return [...context.children].flatMap(([id, children]): Found[] => {
    const feature = context.byId.get(id);
    if (feature?.level !== "card" || !feature.open) return [];
    const late = children
      .filter(endsLate)
      .sort((a, b) => (a.from ?? 0) - (b.from ?? 0) || a.id - b.id);
    if (late.length === 0) return [];
    // What the split dialog of 041 can take: open and not started, in the release.
    const split = children.some((c) => !c.outside && c.open && c.tone === "new");
    const listed = late.map((c) => `#${String(c.id)} in ${sprintName(c, context)}`).join(", ");
    return [
      {
        key: `fit:${String(id)}`,
        kind: "fit",
        targetIds: [id, ...late.map((c) => c.id)],
        title: `${named(feature)} has work that ends after ${shortDay(end)}`,
        why: `Finishing after ${shortDay(end)}, the day work must end by: ${listed}. ${
          split
            ? `"Open Split…" moves what you pick to another release.`
            : "Nothing is left to split off: all of it is started or finished."
        }`,
        options: [],
        ...(split ? { secondary: { type: "split" as const, featureId: id } } : {}),
        ...(late[0]?.from === undefined ? {} : { from: late[0].from }),
        facts: ["fit", id, late.map((c) => [c.id, c.iterationPath.toLowerCase()]), end],
      },
    ];
  });
}
