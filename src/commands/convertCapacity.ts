import * as vscode from "vscode";
import { withFeature } from "../azdo/feature";
import { removedStates } from "../core/planner/query";
import {
  conversionDetails,
  defaultHoursPerDay,
  parseHoursPerDay,
  settingsAfter,
  suggestedDirection,
  MAX_HOURS_PER_DAY,
  type ConvertDirection,
} from "../core/planner/people/unitConversion";
import { readCapacitySettings, type ProjectCapacity } from "../core/planner/people/settings";
import type { ConnectionStore } from "../store/connectionStore";
import type { ProcessStore } from "../store/processStore";
import type { TeamStore } from "../store/teamStore";
import {
  type CapacityUnitConverter,
  type ConvertPreview,
  type ConvertTeam,
  type TaskSetup,
} from "../store/capacityUnitConvert";
import type { ChangeGroup } from "../webview/plannerProtocol";
import { followedTeams, plannerCapacitySetting } from "../vscode/settings";

// Convert team capacity between hours and days (048/FR-011): direction, working hours per day and teams are asked,
// the picked teams' current and future sprints are read fresh, one confirm (with a details preview), then the writes
// and, when every write went through, the project's time unit.

export const CONVERT_CAPACITY_UNIT = "romeo-azdo.convertCapacityUnit";

const FEATURE = "convert capacity unit";

export interface ConvertCapacityDeps {
  connection: ConnectionStore;
  teams: TeamStore;
  processes: Pick<ProcessStore, "processModel" | "teamBacklog">;
  converter: CapacityUnitConverter;
  /** Records a group in the planner's Changes log (only while a release is loaded). */
  record: (group: ChangeGroup) => Promise<void>;
  /** After a write: the held capacity reads are forgotten and the planner reads again. */
  afterWrite: () => void;
  saveSettings: (projectKey: string, value: ProjectCapacity) => Promise<void>;
  openChanges: () => void;
  /** Whether the planner has a release loaded (its Changes log records only then). */
  canUndo: () => boolean;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const unitName = (d: ConvertDirection, after: boolean): string =>
  (d === "toDays") === after ? "days" : "hours";
const plural = (n: number, one: string, many = `${one}s`): string =>
  `${String(n)} ${n === 1 ? one : many}`;

export function registerConvertCapacityCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: ConvertCapacityDeps,
): void {
  // The details preview is a read-only virtual document: no "save changes?" on close.
  const uri = vscode.Uri.from({
    scheme: "romeo-capacity-convert",
    path: "/Capacity conversion.md",
  });
  const changed = new vscode.EventEmitter<vscode.Uri>();
  let text = "";
  context.subscriptions.push(
    changed,
    vscode.workspace.registerTextDocumentContentProvider("romeo-capacity-convert", {
      onDidChange: changed.event,
      provideTextDocumentContent: () => text,
    }),
    vscode.commands.registerCommand(CONVERT_CAPACITY_UNIT, () =>
      run(deps, async (content) => {
        text = content;
        changed.fire(uri);
        await vscode.commands.executeCommand("markdown.showPreview", uri);
      }),
    ),
  );
}

async function run(
  deps: ConvertCapacityDeps,
  showDetails: (content: string) => Promise<void>,
): Promise<void> {
  const ready = deps.connection.ready;
  if (!ready) {
    void vscode.window.showInformationMessage("Connect to an Azure DevOps project first.");
    return;
  }
  const { org, project, projectId, templateTypeId } = ready.connection;
  const key = { org, project, projectId };
  const projectKey = `${org}/${project}`;
  const cfg = readCapacitySettings(plannerCapacitySetting(), projectKey);

  // 1. Direction: away from the project's time unit first.
  const first = suggestedDirection(cfg);
  const options: { label: string; direction: ConvertDirection }[] = [
    { label: "Hours → days", direction: "toDays" },
    { label: "Days → hours", direction: "toHours" },
  ];
  if (first === "toHours") options.reverse();
  const picked = await vscode.window.showQuickPick(
    options.map((o) => ({
      ...o,
      description:
        o.direction === first ? `the project counts in ${unitName(o.direction, false)}` : undefined,
    })),
    {
      title: "Convert team capacity (1/3): direction",
      placeHolder: "Capacity per day and Remaining Work are converted",
    },
  );
  if (!picked) return;
  const direction = picked.direction;

  // 2. Working hours per day.
  const typed = await vscode.window.showInputBox({
    title: "Convert team capacity (2/3): working hours per day",
    prompt: "How many hours make one working day",
    value: String(defaultHoursPerDay(cfg)),
    validateInput: (v) =>
      parseHoursPerDay(v) === undefined
        ? `A number above 0 and at most ${String(MAX_HOURS_PER_DAY)}`
        : undefined,
  });
  const hoursPerDay = typed === undefined ? undefined : parseHoursPerDay(typed);
  if (hoursPerDay === undefined) return;

  // 3. Teams: the followed ones, all picked.
  let refs;
  try {
    refs = await withFeature(FEATURE, () =>
      deps.teams.followedTeams(key, followedTeams(org, project)),
    );
  } catch (e) {
    void vscode.window.showWarningMessage(
      `The teams of ${project} cannot be read: ${messageOf(e)}`,
    );
    return;
  }
  if (refs.length === 0) {
    void vscode.window.showInformationMessage("No followed teams: choose teams first.");
    return;
  }
  const teamPicks = await vscode.window.showQuickPick(
    refs.map((ref) => ({ label: ref.name, ref, picked: true })),
    {
      title: "Convert team capacity (3/3): teams",
      placeHolder: "Their current and future sprints are converted",
      canPickMany: true,
    },
  );
  if (!teamPicks || teamPicks.length === 0) return;

  // 4. Fresh reads.
  let preview: ConvertPreview;
  try {
    preview = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Reading team capacity…" },
      () =>
        withFeature(FEATURE, async () => {
          const loaded = await Promise.all(
            teamPicks.map(async (p) => ({
              ref: p.ref,
              loaded: await deps.teams.team(key, p.ref, false),
            })),
          );
          const teams: ConvertTeam[] = loaded.map(({ ref, loaded: l }) => ({
            id: ref.id,
            name: ref.name,
            areas: l.team.areas.map((a) => ({
              field: l.team.teamField,
              value: a.value,
              includeChildren: a.includeChildren,
            })),
            sprints: l.team.sprints.map((s) => ({
              id: s.id,
              name: s.name,
              path: s.path,
              ...(s.timeFrame ? { timeFrame: s.timeFrame } : {}),
            })),
          }));
          const tasks = await taskSetup(deps, { org, project, templateTypeId }, loaded);
          return deps.converter.preview({
            scope: key,
            teams,
            tasks,
            direction,
            hoursPerDay,
          });
        }),
    );
  } catch (e) {
    void vscode.window.showWarningMessage(`Team capacity cannot be read: ${messageOf(e)}`);
    return;
  }

  const people = new Set(preview.diffs.map((d) => d.personId)).size;
  const sprints = new Set(preview.diffs.map((d) => `${d.teamId}/${d.sprintId}`)).size;
  const unread =
    (preview.unread.length ? ` Not read: ${preview.unread.join(", ")}.` : "") +
    (preview.skipped.length ? ` Skipped: ${preview.skipped.join(" ")}` : "");
  if (preview.diffs.length === 0 && preview.tasks.length === 0) {
    void vscode.window.showInformationMessage(
      `Nothing to convert in the current and future sprints.${unread}`,
    );
    return;
  }

  // 5. One confirm; "Show details" lists every change, then asks again.
  const from = unitName(direction, false);
  const to = unitName(direction, true);
  const sample = preview.diffs[0];
  const sampleText = sample
    ? (() => {
        const [a, v] = Object.entries(sample.old.activities)[0] ?? ["", 0];
        return ` For example ${preview.names[sample.personId] ?? sample.personId}, ${a === "" ? "no activity" : a}: ${String(v)} ${from[0] ?? ""} → ${String(sample.new.activities[a] ?? 0)} ${to[0] ?? ""}.`;
      })()
    : "";
  const taskText = preview.remainingField
    ? `, and the Remaining Work of ${plural(preview.tasks.length, "work item")}`
    : " (the process has no Remaining Work field: work items are left as they are)";
  const undoText = deps.canUndo()
    ? "Undo is in the planner's Changes."
    : "For an Undo, load a release in the planner first: without one the changes are not logged.";
  const detail = [
    `${plural(people, "person", "people")} in ${plural(sprints, "sprint")} of ${plural(teamPicks.length, "team")}${taskText}, from ${from} to ${to} at ${String(hoursPerDay)} h/day.${sampleText}`,
    `Days off are kept. The project's time unit becomes ${to}.${unread}`,
    undoText,
  ].join("\n\n");
  const details = conversionDetails({
    direction,
    hoursPerDay,
    diffs: preview.diffs,
    tasks: preview.tasks,
    team: (id) => preview.sprints.find((s) => s.teamId === id)?.teamName ?? id,
    sprint: (t, id) =>
      preview.sprints.find((s) => s.teamId === t && s.sprintId === id)?.sprintName ?? id,
    person: (id) => preview.names[id] ?? id,
    ...(preview.remainingField ? { remainingField: preview.remainingField } : {}),
  });
  for (;;) {
    const answer = await vscode.window.showWarningMessage(
      `Convert team capacity to ${to}?`,
      { modal: true, detail },
      "Convert",
      "Show details",
    );
    if (answer === "Show details") {
      await showDetails(details);
      continue;
    }
    if (answer !== "Convert") return;
    break;
  }

  // 6. Writes.
  const total = preview.diffs.length + preview.tasks.length;
  const result = await vscode.window
    .withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Converting team capacity to ${to}…`,
      },
      (progress) =>
        withFeature(FEATURE, () =>
          deps.converter.apply({
            scope: key,
            preview,
            onProgress: () => progress.report({ increment: 100 / total }),
          }),
        ),
    )
    .then(
      (r) => r,
      (e: unknown) => {
        void vscode.window.showErrorMessage(`The conversion stopped: ${messageOf(e)}`);
        return undefined;
      },
    );
  if (!result) return;
  if (result.capacity.group.lines.length > 0) await deps.record(result.capacity.group);
  if (result.taskGroup.lines.length > 0) await deps.record(result.taskGroup);
  const written = result.capacity.written.length + result.tasksWritten;
  if (written > 0) deps.afterWrite();

  const label = (id: string) => preview.names[id] ?? id;
  const sprintName = (t: string, id: string) =>
    preview.sprints.find((s) => s.teamId === t && s.sprintId === id)?.sprintName ?? id;
  const problems = [
    ...result.capacity.conflicts.map(
      (d) => `${label(d.personId)} · ${sprintName(d.teamId, d.sprintId)}: changed meanwhile`,
    ),
    ...result.capacity.leftOut.map(
      (d) => `${label(d.personId)} · ${sprintName(d.teamId, d.sprintId)}: no team write permission`,
    ),
    ...result.capacity.failed.map(
      (f) =>
        `${label(f.diff.personId)} · ${sprintName(f.diff.teamId, f.diff.sprintId)}: ${f.message}`,
    ),
    ...result.taskProblems,
    ...preview.unread.map((u) => `${u}: could not be read`),
  ];
  const summary = `${plural(result.capacity.written.length, "capacity entry", "capacity entries")} and ${plural(result.tasksWritten, "work item")} converted to ${to}.`;
  if (problems.length === 0) {
    await deps.saveSettings(projectKey, settingsAfter(cfg, direction, hoursPerDay));
    void vscode.window.showInformationMessage(`${summary} The project's time unit is now ${to}.`);
    return;
  }
  const action = await vscode.window.showWarningMessage(
    `${summary} ${plural(problems.length, "change")} not written, so the time unit stays ${from}. Undo the written ones before running it again: a rerun would convert them twice.`,
    ...(deps.canUndo() ? ["Open Changes"] : []),
    "Show problems",
  );
  if (action === "Open Changes") deps.openChanges();
  else if (action === "Show problems")
    await showDetails(`# Not converted\n\n${problems.map((p) => `- ${p}`).join("\n")}\n`);
}

/** The Task types, Removed states and Remaining Work field, from the first picked team with a backlog. */
async function taskSetup(
  deps: ConvertCapacityDeps,
  p: { org: string; project: string; templateTypeId: string },
  loaded: readonly {
    ref: { id: string };
    loaded: Awaited<ReturnType<TeamStore["team"]>>;
  }[],
): Promise<TaskSetup> {
  const process = await deps.processes.processModel(p);
  for (const { ref, loaded: l } of loaded) {
    const backlog = await deps.processes.teamBacklog(p, ref.id, l.settings).catch(() => undefined);
    if (!backlog) continue;
    const types = backlog.levels.find((x) => x.kind === "task")?.types ?? [];
    return {
      types,
      removedStates: removedStates(process),
      ...(backlog.fieldRoles.remainingWork
        ? { remainingField: backlog.fieldRoles.remainingWork }
        : {}),
    };
  }
  return { types: [], removedStates: [] };
}
