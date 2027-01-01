// The filters of the Release planner's header: `useFilters` over the board of `useReleaseFind`.
import { findExamples, findProperties, findValues } from "../../core/planner/find.ts";
import { useFilters, type Filters } from "../find/useFilters.tsx";
import type { PlanSnapshot, PlannerMessage } from "../plannerProtocol.ts";
import { vsCodeApi } from "../vscode.ts";
import type { ReleaseFind } from "./useReleaseFind.ts";

export function useReleaseFilters(
  { board, find }: ReleaseFind,
  plan: PlanSnapshot | undefined,
): Filters {
  return useFilters({
    filters: find.state.filters,
    board,
    findProperties,
    findValues,
    findExamples,
    types: plan?.types,
    items: plan?.items,
    addedFields: plan?.addedFields,
    post: (message) => vsCodeApi().postMessage(message satisfies PlannerMessage),
    readTypes:
      plan && plan.typesWith === undefined
        ? () => vsCodeApi().postMessage({ type: "filterTypesNeeded" } satisfies PlannerMessage)
        : undefined,
  });
}
