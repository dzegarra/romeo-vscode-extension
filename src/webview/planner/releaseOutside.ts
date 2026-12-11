import type { PlanItemModel } from "../components/PlanCard/planCardTypes.ts";
import type { CapacityData } from "../plannerProtocol.ts";

/**
 * The Release planner's cards with the mark of work assigned outside (045/FR-019). The page keeps no join edits,
 * so the action opens the Capacity planner, where Add and Apply live.
 */
export function withOutsideMarks(
  items: ReadonlyMap<number, PlanItemModel>,
  capacity: Pick<CapacityData, "outside" | "people"> | undefined,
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
        text:
          o.reason === "notMember"
            ? `${name} is not a member of ${o.team}`
            : `${name} has no capacity in ${o.team} · ${o.sprint}`,
        action: `Add ${name} in the Capacity planner…`,
        onAdd: openCapacityPlanner,
      },
    });
  }
  return out;
}
