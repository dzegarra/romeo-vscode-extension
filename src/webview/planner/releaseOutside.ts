import type { PlanItemModel } from "../components/PlanCard/planCardTypes.ts";
import type { CapacityData } from "../plannerProtocol.ts";

type OutsideInput = Pick<CapacityData, "outside" | "people"> | undefined;

/** The card's mark text for one outside item: "Rosa is not a member of Team B". */
function outsideText(capacity: OutsideInput, key: string): string | undefined {
  const o = capacity?.outside?.[key];
  if (!o) return undefined;
  const name = capacity?.people?.find((p) => p.key === o.person)?.name ?? o.person;
  return o.reason === "notMember"
    ? `${name} is not a member of ${o.team}`
    : `${name} has no capacity in ${o.team} · ${o.sprint}`;
}

/** The native tooltip of the header's "N items assigned outside": what it means, then one line per item id. */
export function outsideTip(capacity: OutsideInput): string | undefined {
  const keys = Object.keys(capacity?.outside ?? {}).sort((a, b) => Number(a) - Number(b));
  if (keys.length === 0) return undefined;
  return [
    "Work assigned to someone with no capacity entry in the item's team sprint: it counts in their load, not in the team's capacity.",
    "Fix: Add them to the sprint from the item's card, or reassign the item.",
    "",
    ...keys.map((k) => `#${k}: ${outsideText(capacity, k)}`),
  ].join("\n");
}

/**
 * The Release planner's cards with the mark of work assigned outside (045/FR-019). The page keeps no join edits,
 * so the action opens the Capacity planner, where Add and Apply live.
 */
export function withOutsideMarks(
  items: ReadonlyMap<number, PlanItemModel>,
  capacity: OutsideInput,
  openCapacityPlanner: () => void,
): ReadonlyMap<number, PlanItemModel> {
  const outside = capacity?.outside;
  if (!outside || Object.keys(outside).length === 0) return items;
  const out = new Map(items);
  for (const [key, o] of Object.entries(outside)) {
    const item = out.get(Number(key));
    if (!item) continue;
    const name = capacity?.people?.find((p) => p.key === o.person)?.name ?? o.person;
    out.set(item.id, {
      ...item,
      outside: {
        text: outsideText(capacity, key) ?? "",
        action: `Add ${name} in the Capacity planner…`,
        onAdd: openCapacityPlanner,
      },
    });
  }
  return out;
}
