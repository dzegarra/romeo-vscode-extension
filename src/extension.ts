import * as vscode from "vscode";
import { Auth } from "./azdo/auth";
import { Gateway } from "./azdo/gateway";
import { ConnectionStore } from "./store/connectionStore";
import { ProcessStore } from "./store/processStore";
import { TeamStore } from "./store/teamStore";
import { registerTeamCommands } from "./commands/teams";
import { registerConnectionCommands } from "./commands/connection";
import { readWorkItems } from "./azdo/batch";
import { usageReport } from "./azdo/usageReport";
import { DiskCache } from "./azdo/diskCache";
import { currentFeature } from "./azdo/feature";
import { registerDiskCache } from "./vscode/diskCacheSetup";
import { queryIds } from "./azdo/endpoints/wiql";
import { buildViewModel } from "./core/myWork/viewModel";
import { localDate } from "./core/sprints/workingDays";
import { MyWorkStore } from "./store/myWorkStore";
import { MY_WORK_VIEW, MyWorkView } from "./views/myWorkView";
import type { PageMessage } from "./webview/protocol";
import { PAGE_COMMANDS } from "./webview/protocol";
import { menuTargetId } from "./webview/contextMenu";
import { GitRemotes } from "./vscode/gitRemotes";
import {
  affectsConnection,
  affectsTeams,
  connectionSettings,
  doneForDependencies,
  followedTeams,
} from "./vscode/settings";

// Activation wires the stores, views and commands together; nothing else lives here.

const OFFLINE_RETRY_MS = 60_000;

export function activate(context: vscode.ExtensionContext): void {
  const auth = new Auth({
    getSession: (provider, scopes, options) =>
      vscode.authentication.getSession(provider, scopes, options),
    state: context.globalState,
    secrets: context.secrets,
  });
  const gateway = new Gateway({ auth });
  // Answers that can no longer change, kept between restarts (006/FR-005). No phase-one read uses it
  // yet: work item histories and pull requests will.
  const diskCache = new DiskCache(undefined, () => gateway.log.cacheHit(currentFeature()));
  const disk = registerDiskCache(context, diskCache);
  context.subscriptions.push(...disk.disposables);
  const git = new GitRemotes();
  const connection = new ConnectionStore({
    settings: connectionSettings,
    remotes: () => git.remotes(),
    gateway,
    auth,
  });
  const processes = new ProcessStore(gateway);
  const teams = new TeamStore(gateway);
  const myWork = new MyWorkStore({
    teams,
    processes,
    query: (org, project, wiql) => queryIds(gateway, org, project, wiql),
    read: (org, ids, shape) => readWorkItems(gateway, org, ids, shape),
    followed: followedTeams,
    doneForDependencies,
  });
  context.subscriptions.push(git);

  // The sidebar: the view model is rebuilt from the stores on every change and posted to the page.
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const view = new MyWorkView(context.extensionUri, (m) => void onPageMessage(m));
  const render = () => {
    const ready = connection.ready;
    const until = ready ? gateway.throttledUntil(ready.connection.org) : undefined;
    view.update(
      buildViewModel({
        connection: connection.state,
        list: myWork.state,
        today: localDate(new Date()),
        ...(until !== undefined ? { throttledUntil: until } : {}),
        clock,
      }),
    );
  };
  const reloadList = () => {
    const ready = connection.ready;
    if (ready) void myWork.refresh(ready.connection, ready.me);
    else myWork.reset();
  };

  async function onPageMessage(m: PageMessage): Promise<void> {
    const ready = connection.ready;
    switch (m.type) {
      case "open":
      case "copyLink": {
        if (!ready) return;
        const { org, project } = ready.connection;
        const url = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_workitems/edit/${m.id}`;
        if (m.type === "open") await vscode.env.openExternal(vscode.Uri.parse(url));
        else {
          await vscode.env.clipboard.writeText(url);
          vscode.window.setStatusBarMessage(`Copied the link to #${m.id}`, 3000);
        }
        return;
      }
      case "refresh":
        await vscode.commands.executeCommand("ado.refresh");
        return;
      case "command":
        if ((PAGE_COMMANDS as readonly string[]).includes(m.command))
          await vscode.commands.executeCommand(m.command);
        return;
      case "ready":
        return;
    }
  }

  let offlineTimer: NodeJS.Timeout | undefined;
  const onState = connection.onDidChange((s) => {
    clearTimeout(offlineTimer);
    if (s.kind === "offline")
      offlineTimer = setTimeout(() => void connection.refresh(), OFFLINE_RETRY_MS);
    if (s.kind !== "loading") reloadList();
    render();
  });
  const onList = myWork.onDidChange(render);
  const offThrottle = gateway.onThrottleChange(render);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(MY_WORK_VIEW, view), view, {
    dispose: () => {
      onState.dispose();
      onList.dispose();
      offThrottle();
      clearTimeout(offlineTimer);
    },
  });

  registerConnectionCommands(context, { store: connection, auth, gateway });
  registerTeamCommands(context, { connection, teams });
  context.subscriptions.push(
    // Refresh reads everything again, the caches of 002 and 003 included (006 story 1).
    // The right-click menu of a work item row (004 T014): the argument is the row's menu context.
    vscode.commands.registerCommand("ado.copyId", async (arg: unknown) => {
      const id = menuTargetId(arg);
      if (id === undefined) return;
      await vscode.env.clipboard.writeText(String(id));
      vscode.window.setStatusBarMessage(`Copied #${id}`, 3000);
    }),
    vscode.commands.registerCommand("ado.copyLink", async (arg: unknown) => {
      const id = menuTargetId(arg);
      if (id !== undefined) await onPageMessage({ type: "copyLink", id });
    }),
    // Show Azure DevOps usage (006 story 3): a read-only Markdown preview of the request log.
    vscode.commands.registerCommand("ado.showUsage", async () => {
      const content = usageReport({
        ...(connection.ready ? { org: connection.ready.connection.org } : {}),
        now: Date.now(),
        startedAt: gateway.log.startedAt,
        records: gateway.log.all(),
        sinceStart: gateway.log.sinceStart(),
        clock,
        ...(await disk.info().then((info) => (info ? { disk: info } : {}))),
      });
      const doc = await vscode.workspace.openTextDocument({ content, language: "markdown" });
      await vscode.commands.executeCommand("markdown.showPreview", doc.uri);
    }),
    vscode.commands.registerCommand("ado.refresh", () => {
      processes.clear();
      teams.clear();
      return connection.refresh();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (affectsConnection(e)) void connection.refresh();
      else if (affectsTeams(e)) reloadList();
    }),
    git.onDidChange(() => void connection.refresh()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => void connection.refresh()),
    context.secrets.onDidChange(() => {
      auth.forgetPatCache();
      void connection.refresh();
    }),
    vscode.authentication.onDidChangeSessions((e) => {
      if (e.provider.id !== "microsoft") return;
      auth.sessionsChanged();
      void connection.refresh({ forgetIdentity: true });
    }),
  );

  void connection.refresh();
}

export function deactivate(): void {
  // Everything is released through context.subscriptions.
}
