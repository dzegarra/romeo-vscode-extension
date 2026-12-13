import * as vscode from "vscode";
import { dayOfDate, dayToIso, parseDay } from "../core/planner/dates";
import type { ProjectCapacity } from "../core/planner/people/settings";
import type { Release, ReleaseNode } from "../core/planner/release";
import { OPEN_DETAILS } from "../commands/details";
import { config } from "../vscode/settings";
import type { PlannerFeatureDeps, PlannerPanelLike } from "./plannerPanel";
import type { AvatarLinks } from "./avatarLinks";
import { shellHtml } from "./shell";

// The real panel of the Release planner (032): a `WebviewPanel` in the active column, nothing kept
// while hidden, the strict shell of `shell.ts` with the page bundle `planner.js` / `planner.css`.
// No serializer is registered.

export const PLANNER_VIEW_TYPE = "romeo-azdo.planner";
/** The Capacity planner (035): a second panel on the same store, the same page bundle booted with `view: "capacity"`. */
export const CAPACITY_VIEW_TYPE = "romeo-azdo.capacityPlanner";

function createPanelOf(
  extensionUri: vscode.Uri,
  viewType: string,
  title: string,
  column: vscode.ViewColumn,
  rootData: Record<string, string>,
  iconName: string,
  avatars?: AvatarLinks,
): () => PlannerPanelLike {
  const root = vscode.Uri.joinPath(extensionUri, "dist", "webview");
  return () => {
    const panel = vscode.window.createWebviewPanel(viewType, title, column, {
      enableScripts: true,
      retainContextWhenHidden: false,
      localResourceRoots: [root],
    });
    const icon = (theme: string) =>
      vscode.Uri.joinPath(extensionUri, "media", "icons", `${iconName}-${theme}.svg`);
    panel.iconPath = { light: icon("light"), dark: icon("dark") };
    panel.webview.html = shellHtml(
      panel.webview.cspSource,
      (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "planner",
      rootData,
    );
    if (!avatars) return panel;
    const link = avatars.create(
      (m) => void panel.webview.postMessage(m),
      () => panel.visible,
    );
    panel.onDidDispose(() => link.dispose());
    panel.onDidChangeViewState(() => {
      if (panel.visible) link.shown();
    });
    return {
      get visible() {
        return panel.visible;
      },
      webview: {
        postMessage: (m) => panel.webview.postMessage(m),
        onDidReceiveMessage: (listener) =>
          panel.webview.onDidReceiveMessage((raw: unknown) => {
            if (!link.intercept(raw)) listener(raw);
          }),
      },
      onDidChangeViewState: (l) => panel.onDidChangeViewState(l),
      onDidDispose: (l) => panel.onDidDispose(() => l()),
      reveal: () => panel.reveal(),
      dispose: () => panel.dispose(),
    };
  };
}

export const createPlannerPanel = (
  extensionUri: vscode.Uri,
  avatars?: AvatarLinks,
): (() => PlannerPanelLike) =>
  createPanelOf(
    extensionUri,
    PLANNER_VIEW_TYPE,
    "Release planner",
    vscode.ViewColumn.Active,
    {},
    "release-planner",
    avatars,
  );

/** The Capacity planner opens as a tab of its own in the active group (full width), as the Release planner does. */
export const createCapacityPlannerPanel = (
  extensionUri: vscode.Uri,
  avatars?: AvatarLinks,
): (() => PlannerPanelLike) =>
  createPanelOf(
    extensionUri,
    CAPACITY_VIEW_TYPE,
    "Capacity planner",
    vscode.ViewColumn.Active,
    { view: "capacity" },
    "capacity-planner",
    avatars,
  );

const DATE_RANGE = "Date range…";

/** The release menu: the nodes holding planner sprints, then "Date range…" (two dates asked). */
export async function pickPlannerRelease(
  releases: readonly ReleaseNode[],
  current?: Release,
): Promise<Release | undefined> {
  type Item = vscode.QuickPickItem & { node?: ReleaseNode };
  const items: Item[] = releases.map((node) => ({
    label: `${" ".repeat(node.depth)}${node.name}`,
    node,
    ...(current?.kind === "node" && current.path === node.path ? { description: "current" } : {}),
  }));
  items.push({ label: DATE_RANGE });
  const picked = await vscode.window.showQuickPick(items, { placeHolder: "Release" });
  if (!picked) return undefined;
  if (picked.node) return { kind: "node", path: picked.node.path };
  const today = dayOfDate(new Date());
  const ask = async (prompt: string, value: string): Promise<number | undefined> => {
    const text = await vscode.window.showInputBox({
      prompt,
      value,
      validateInput: (v) => (parseDay(v.trim()) === undefined ? "Use YYYY-MM-DD" : undefined),
    });
    return text === undefined ? undefined : parseDay(text.trim());
  };
  const start = await ask("First day (YYYY-MM-DD)", dayToIso(today));
  if (start === undefined) return undefined;
  const end = await ask("Last day (YYYY-MM-DD)", dayToIso(start + 90));
  if (end === undefined) return undefined;
  return end < start ? { kind: "range", start: end, end: start } : { kind: "range", start, end };
}

/** The Epic's colour goes to `romeo-azdo.planner.epicColours`; the setting change reloads the plan. */
export async function saveEpicColour(id: number, colour: string): Promise<void> {
  const current = config().get<Record<string, string>>("planner.epicColours") ?? {};
  await config().update(
    "planner.epicColours",
    { ...current, [String(id)]: colour },
    vscode.ConfigurationTarget.Global,
  );
}

/** The page's `openItem`: the work item in the Details panel. */
export const openPlannerItem: PlannerFeatureDeps["openItem"] = (id) =>
  vscode.commands.executeCommand(OPEN_DETAILS, id);

/** The page's `capacitySettings`: the entry of the project in `romeo-azdo.planner.capacity` (application scope). */
export async function saveCapacitySettings(
  projectKey: string,
  value: ProjectCapacity,
): Promise<void> {
  const raw = config().get<unknown>("planner.capacity");
  const current =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  await config().update(
    "planner.capacity",
    { ...current, [projectKey]: value },
    vscode.ConfigurationTarget.Global,
  );
}

/**
 * The page's `hiddenPeople`: the project's entry of `romeo-azdo.planner.capacity` keeps its other values as they are
 * and takes the new list (none: the key goes). The setting change makes the host send the capacity again.
 */
export async function saveHiddenPeople(projectKey: string, people: string[]): Promise<void> {
  const raw = config().get<unknown>("planner.capacity");
  const current =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const old = current[projectKey];
  const { hiddenPeople: _gone, ...rest } =
    typeof old === "object" && old !== null && !Array.isArray(old)
      ? (old as Record<string, unknown>)
      : {};
  await config().update(
    "planner.capacity",
    { ...current, [projectKey]: people.length ? { ...rest, hiddenPeople: people } : rest },
    vscode.ConfigurationTarget.Global,
  );
}
