import * as vscode from "vscode";
import type { Auth } from "../azdo/auth";
import { isAzdoError } from "../azdo/errors";
import { projects, type Project } from "../azdo/endpoints/core";
import { withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import type { ConnectionStore } from "../store/connectionStore";
import { clearAll } from "../store/data/dataLayer";
import { connectionSettings, saveConnection, SECTION } from "../vscode/settings";

// The commands of spec 001: sign in and out, choose a project, personal access token.

function orgOf(store: ConnectionStore): string | undefined {
  const s = store.state;
  if (s.kind === "ready") return s.connection.org;
  if ("org" in s) return s.org;
  return connectionSettings().organization;
}

async function askOrg(store: ConnectionStore): Promise<string | undefined> {
  const value = await vscode.window.showInputBox({
    title: "Azure DevOps organization",
    prompt: "The name in https://dev.azure.com/<organization>",
    value: orgOf(store) ?? "",
    ignoreFocusOut: true,
    validateInput: (v) =>
      /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(v.trim()) ? undefined : "Only letters, digits and dashes",
  });
  return value?.trim() || undefined;
}

export function registerConnectionCommands(
  context: vscode.ExtensionContext,
  deps: {
    store: ConnectionStore;
    auth: Auth;
    gateway: Gateway;
    /** Deletes the saved copy (036/FR-017). */
    clearSaved?: () => Promise<void>;
  },
): void {
  const { store, auth, gateway } = deps;
  const refresh = () => store.refresh({ forgetIdentity: true });

  const readProjects = (org: string) =>
    vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Reading the projects of ${org}…`,
      },
      () => withFeature("choose project", () => projects(gateway, org)),
    );

  /**
   * The projects of `org`. Choosing a project is an explicit user action, so when the list
   * needs a sign-in it opens the Microsoft sign-in (001/FR-008) and reads the list again.
   */
  async function listProjects(org: string): Promise<Project[] | undefined> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await readProjects(org);
      } catch (e) {
        if (!isAzdoError(e, "signInRequired") || attempt > 0) {
          void vscode.window.showWarningMessage(
            `The projects of ${org} cannot be read${isAzdoError(e) ? `: ${e.message}` : "."}`,
          );
          return undefined;
        }
        if (await auth.usesPat(org)) {
          const replace = "Replace the token…";
          const answer = await vscode.window.showWarningMessage(
            `Azure DevOps refused the personal access token for ${org}, or it has expired.`,
            replace,
          );
          if (answer === replace) await vscode.commands.executeCommand("romeo-azdo.usePat");
          return undefined;
        }
        try {
          if (!(await auth.signIn())) return undefined;
        } catch {
          return undefined; // the user closed the dialog
        }
        void refresh();
      }
    }
    return undefined;
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("romeo-azdo.signIn", async () => {
      try {
        await auth.signIn();
      } catch {
        return; // the user closed the dialog
      }
      await refresh();
    }),
    vscode.commands.registerCommand("romeo-azdo.signOut", async () => {
      const org = orgOf(store);
      await auth.signOut(org ? [org] : []);
      clearAll(); // 036/FR-017
      void deps.clearSaved?.();
      await refresh();
    }),
    vscode.commands.registerCommand("romeo-azdo.openSettings", () =>
      vscode.commands.executeCommand(
        "workbench.action.openSettings",
        `@ext:${context.extension.id} ${SECTION}.`,
      ),
    ),
    vscode.commands.registerCommand("romeo-azdo.openOrganization", async () => {
      const org = orgOf(store);
      if (org)
        await vscode.env.openExternal(
          vscode.Uri.parse(`https://dev.azure.com/${encodeURIComponent(org)}`),
        );
    }),
    vscode.commands.registerCommand("romeo-azdo.chooseProject", async () => {
      const known = orgOf(store);
      let org = known ?? (await askOrg(store));
      if (!org) return;
      let list = await listProjects(org);
      if (!list) return;
      if (known) {
        // The organization is known: its projects are listed at once, with a way to another one.
        const other = "Another organization…";
        const items: vscode.QuickPickItem[] = [
          ...list.map((p) => ({ label: p.name })).sort((a, b) => a.label.localeCompare(b.label)),
          { label: "", kind: vscode.QuickPickItemKind.Separator },
          { label: other },
        ];
        const choice = await vscode.window.showQuickPick(items, {
          title: `Project in ${org}`,
          placeHolder: "Choose the project of this window",
        });
        if (!choice) return;
        if (choice.label !== other) {
          await saveConnection(org, choice.label);
          return;
        }
        const asked = await askOrg(store);
        if (!asked) return;
        org = asked;
        list = await listProjects(org);
        if (!list) return;
      }
      const picked = await vscode.window.showQuickPick(
        list.map((p) => ({ label: p.name })).sort((a, b) => a.label.localeCompare(b.label)),
        {
          title: `Project in ${org}`,
          placeHolder: "Choose the project of this window",
        },
      );
      if (!picked) return;
      await saveConnection(org, picked.label);
      // The setting change triggers a refresh.
    }),
    vscode.commands.registerCommand("romeo-azdo.usePat", async () => {
      const org = orgOf(store) ?? (await askOrg(store));
      if (!org) return;
      const pat = await vscode.window.showInputBox({
        title: `Personal access token for ${org}`,
        prompt:
          "An organization-scoped token with Work Items (read & write), Code (read & write), Build (read), Project and Team (read) and, for photos, Graph (read). Stored in VS Code secret storage.",
        password: true,
        ignoreFocusOut: true,
      });
      if (!pat?.trim()) return;
      await auth.storePat(org, pat.trim());
      await refresh();
    }),
    vscode.commands.registerCommand("romeo-azdo.removePat", async () => {
      const org = orgOf(store);
      if (!org) return;
      await auth.removePat(org);
      await refresh();
    }),
  );
}
