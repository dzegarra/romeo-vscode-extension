import * as vscode from "vscode";
import {
  ASSIGN_TO_COMMAND,
  candidateDescription,
  parseAssignTarget,
  rankedPeople,
  type CandidateCapacity,
  type TeamPerson,
} from "../core/planner/people/assignMenu";

// Assign to… on a card of the Release planner or the Capacity planner (035/FR-015, FR-019): a native QuickPick of the
// people of the planner teams, ranked like the drawer (activity, team, free room), with the search of the QuickPick over
// all of them. The picked cards (one or several) go to one `assignDrop` with the sprint kept; the writer asks with
// its one dialog. Only in PBI estimates and while the plan is unlocked.

/** What the first card says: the ranking is for it (a pick of several cards uses the first one's team and sprint). */
export interface AssignItemInfo {
  team: string;
  sprint: string;
  activity?: string;
  estimate?: number;
}

export interface PlannerAssignDeps {
  /** The plan is unlocked and Capacity is in PBI estimates. */
  editing(): boolean;
  item(id: number): AssignItemInfo | undefined;
  capacity(): CandidateCapacity | undefined;
  /** The members of the planner teams. */
  people(): Promise<TeamPerson[]>;
  pick(
    rows: readonly { label: string; description: string }[],
    title: string,
  ): Promise<number | undefined>;
  assign(ids: readonly number[], signIn: string): Promise<void>;
}

export function plannerAssignCommand(
  deps: PlannerAssignDeps,
): (argument?: unknown) => Promise<void> {
  return async (argument) => {
    const ids = parseAssignTarget(argument);
    if (!ids || !deps.editing()) return;
    const first = deps.item(ids[0] as number);
    const data = deps.capacity();
    if (!first || !data) return;
    const ranked = rankedPeople(await deps.people(), data, first);
    if (ranked.length === 0) return;
    const rows = ranked.map((r) => ({
      label: r.name,
      description: candidateDescription(r.candidate, first.activity),
    }));
    const title =
      ids.length === 1 ? `Assign #${String(ids[0])} to…` : `Assign ${String(ids.length)} items to…`;
    const picked = await deps.pick(rows, title);
    const who = picked === undefined ? undefined : ranked[picked];
    if (who) await deps.assign(ids, who.signIn);
  };
}

export function registerPlannerAssignCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: Omit<PlannerAssignDeps, "pick">,
): void {
  const full: PlannerAssignDeps = {
    ...deps,
    pick: async (rows, title) => {
      const picked = await vscode.window.showQuickPick(
        rows.map((r, i) => ({ ...r, index: i })),
        { title, placeHolder: "Search a person of the planner teams", matchOnDescription: true },
      );
      return picked?.index;
    },
  };
  context.subscriptions.push(
    vscode.commands.registerCommand(ASSIGN_TO_COMMAND, (arg?: unknown) =>
      plannerAssignCommand(full)(arg).catch(
        (e: unknown) =>
          void vscode.window.showErrorMessage(e instanceof Error ? e.message : String(e)),
      ),
    ),
  );
}
