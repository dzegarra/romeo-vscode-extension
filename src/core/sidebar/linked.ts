import type { LinkedItemModel } from "../../webview/protocol";
import { teamOf } from "../cards/workItemCard";
import type { TeamPalette } from "../cards/teamColors";
import type { MyWorkList } from "../myWork/model";
import { stateOf, typeOf } from "../myWork/viewModel";
import type { ProcessModel } from "../process/model";
import { classify } from "../process/stateCategory";

// The linked work items outside the list (canvas v208), as the page draws them: the type and state
// from the process, the team of the sprint the item is in (when a followed team's sprint holds it).

/** What the store holds of one item (`LinkedEntry` of the store, as plain data here). */
export type LinkedHeld =
  | {
      status: "read";
      id: number;
      title: string;
      type: string;
      state: string;
      iterationPath?: string;
    }
  | { status: "reading" | "failed" | "unavailable"; id: number };

export function linkedModels(
  held: ReadonlyMap<number, LinkedHeld>,
  list: MyWorkList,
  process: ProcessModel,
  opts: {
    resolvedCountsAsDone: boolean;
    followedTeams: readonly string[];
    teamColors?: TeamPalette;
  },
): Record<number, LinkedItemModel> | undefined {
  if (held.size === 0) return undefined;
  const teamByPath = new Map<string, string>();
  for (const g of list.groups) {
    const team = g.teams[0]?.name;
    if (team) teamByPath.set(g.sprint.path.toLowerCase(), team);
  }
  const out: Record<number, LinkedItemModel> = {};
  for (const e of held.values()) {
    if (e.status !== "read") {
      out[e.id] = { id: e.id, status: e.status };
      continue;
    }
    const category = classify(process, e.type, e.state, {
      resolvedCountsAsDone: opts.resolvedCountsAsDone,
    });
    const team = teamOf(
      e.iterationPath ? teamByPath.get(e.iterationPath.toLowerCase()) : undefined,
      opts.followedTeams,
      opts.teamColors,
    );
    out[e.id] = {
      id: e.id,
      title: e.title,
      type: typeOf(process, e.type),
      state: stateOf(process, e.type, e.state, category),
      ...(team ? { team } : {}),
    };
  }
  return out;
}
