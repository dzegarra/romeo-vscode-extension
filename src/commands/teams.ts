import * as vscode from "vscode";
import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { ConnectionStore } from "../store/connectionStore";
import type { TeamStore } from "../store/teamStore";
import { followedTeams, saveFollowedTeams } from "../vscode/settings";

// Choose teams… (003 story 2): every team of the project, my teams first, the followed ones ticked.

export function registerTeamCommands(
  context: vscode.ExtensionContext,
  deps: { connection: ConnectionStore; teams: TeamStore },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("ado.chooseTeams", async () => {
      const ready = deps.connection.ready;
      if (!ready) {
        void vscode.window.showInformationMessage("Connect to an Azure DevOps project first.");
        return;
      }
      const { org, project, projectId } = ready.connection;
      const key = { org, project, projectId };
      let lists;
      try {
        lists = await withFeature("choose teams", () =>
          Promise.all([deps.teams.allTeams(key), deps.teams.myTeams(key)]),
        );
      } catch (e) {
        void vscode.window.showWarningMessage(
          `The teams of ${project} cannot be read${isAzdoError(e) ? `: ${e.message}` : "."}`,
        );
        return;
      }
      const [all, mine] = lists;
      const mineIds = new Set(mine.map((t) => t.id));
      const saved = followedTeams(org, project);
      const followed = new Set((saved ?? mine.map((t) => t.name)).map((n) => n.toLowerCase()));
      const items = [...all]
        .sort(
          (a, b) =>
            Number(mineIds.has(b.id)) - Number(mineIds.has(a.id)) || a.name.localeCompare(b.name),
        )
        .map((t) => ({
          label: t.name,
          description: mineIds.has(t.id) ? "your team" : undefined,
          picked: followed.has(t.name.toLowerCase()),
        }));
      const picked = await vscode.window.showQuickPick(items, {
        title: `Teams to follow in ${project}`,
        placeHolder: "The current sprints of these teams are shown",
        canPickMany: true,
      });
      if (!picked) return;
      await saveFollowedTeams(
        org,
        project,
        picked.map((p) => p.label),
      );
    }),
  );
}
