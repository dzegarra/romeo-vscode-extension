import { isAzdoError } from "../azdo/errors";
import {
  createIteration,
  deleteIteration,
  isNoIterationPermission,
  iterationTree,
  readIteration,
} from "../azdo/endpoints/wit";
import { queryIds } from "../azdo/endpoints/wiql";
import {
  addTeamIteration,
  isNoTeamWritePermission,
  removeTeamIteration,
  teamCapacity,
} from "../azdo/endpoints/work";
import { withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import type { IterationNode } from "../core/answers";
import type { Cadence } from "../core/planner/cadences";
import { newGroup, withLine } from "../core/planner/changes";
import { nearestDay, type Day } from "../core/planner/dates";
import { quote } from "../core/planner/query";
import type { TeamSprint } from "../core/planner/release";
import {
  planSprints,
  sprintDrafts,
  sprintLine,
  sprintRun,
  usualWeekdays,
  type SiblingIteration,
  type SprintContext,
  type SprintDraft,
  type SprintRun,
  type SprintStep,
} from "../core/planner/sprintDrafts";
import {
  decideSprintUndo,
  sprintIterations,
  type IterationCheck,
  type SprintWrite,
  type UndoIteration,
} from "../core/planner/sprintUndo";
import { nodePathToItemPath, samePath } from "../core/sprints/paths";
import type {
  ChangeGroup,
  ChangeLine,
  PlannerHostMessage,
  SprintEntry,
} from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import { releaseKeyOf } from "./plannerWriter";

// Creating the projected sprints of a cadence and undoing it (040, FR-010 to FR-014): one write at a time,
// each recorded in the change log of the release as soon as it is answered; errors are told apart by
// `typeKey`. The page sends only names, dates and the number of sprints: parents and teams are the host's.
// The busy flag and the log are the planner writer's. No `vscode` import.

const FEATURE = "releasePlanner";
const NO_CREATE = "You need permission to create iterations in this project.";
const NO_DELETE = "You need permission to delete iterations in this project.";
const STALE = "The sprint dialog is out of date: open it again.";

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const sameId = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** What the creator needs of a planner team: from the plan's loads, no request. */
export interface SprintTeam {
  name: string;
  id: string;
  workingDays: readonly string[];
  /** Every dated sprint of the team, in any release. */
  sprints: readonly TeamSprint[];
}

export interface SprintCreatorDeps {
  gateway: Gateway;
  connection: () => Connection | undefined;
  /** The plan on screen. */
  plan: () => LoadedPlan | undefined;
  /** The planner teams of the plan on screen. */
  teams: () => readonly SprintTeam[];
  /** The planner writer: its busy flag and its change log. */
  writer: {
    readonly busy: boolean;
    /** Takes the busy flag; the answer gives it back. Undefined: already taken. */
    hold(): (() => void) | undefined;
    record(group: ChangeGroup, key?: string): Promise<void>;
    groupById(id: string): ChangeGroup | undefined;
  };
  /** Drops the cached iteration tree and the sprints of these teams (team ids). */
  forget: (teamIds: readonly string[]) => void;
  reload: () => Promise<void>;
  post: (message: PlannerHostMessage) => void;
  now?: () => number;
  newId?: () => string;
}

/** The dialog on screen: what was read to open it. */
interface Session {
  connection: Connection;
  /** The release's key in the change log. */
  key: string;
  drafts: SprintDraft[];
  context: SprintContext;
  teams: readonly SprintTeam[];
  /** The cadence's teams, by name. */
  cadenceTeams: readonly string[];
}

function findNode(
  node: IterationNode,
  match: (n: IterationNode) => boolean,
): IterationNode | undefined {
  if (match(node)) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, match);
    if (found) return found;
  }
  return undefined;
}

const itemPathOf = (node: IterationNode, fallback: string): string =>
  node.path ? nodePathToItemPath(node.path) : fallback;

/** The iterations under the parents of the sprint the new ones follow. */
function siblingsOf(root: IterationNode, run: SprintRun): SiblingIteration[] {
  const parents = new Map<string, string>();
  for (const m of run.after.members) {
    const parent = m.path.slice(0, m.path.lastIndexOf("\\"));
    parents.set(parent.toLowerCase(), parent);
  }
  return [...parents.values()].flatMap((parent) => {
    const node = findNode(root, (n) => !!n.path && samePath(nodePathToItemPath(n.path), parent));
    return (node?.children ?? []).map((child): SiblingIteration => {
      const start = nearestDay(child.attributes?.startDate);
      const end = nearestDay(child.attributes?.finishDate);
      return {
        parent,
        name: child.name,
        id: child.identifier,
        ...(start === undefined ? {} : { start }),
        ...(end === undefined ? {} : { end }),
      };
    });
  });
}

function contextOf(
  cadence: Cadence,
  run: SprintRun,
  siblings: SiblingIteration[],
  teams: readonly SprintTeam[],
): SprintContext {
  // A created sprint after the new ones can be overlapped by them; the one before has its own check.
  const own = new Set(
    cadence.sprints
      .slice(0, cadence.sprints.indexOf(run.after) + 1)
      .flatMap((s) => s.members.map((m) => `${m.team}\n${m.path.toLowerCase()}`)),
  );
  // A sprint on a parent of the new ones (the release iteration) holds them: not an overlap.
  const paths = run.after.members.map((m) => m.path.toLowerCase());
  const isParent = (path: string): boolean =>
    paths.some((p) => p.startsWith(`${path.toLowerCase()}\\`));
  return {
    siblings,
    usual: usualWeekdays(cadence.sprints),
    previousEnd: run.after.end,
    previousLabel: run.after.label,
    labels: run.sprints.map((s) => s.label),
    others: teams.flatMap((t) =>
      t.sprints
        .filter((s) => !own.has(`${t.name}\n${s.path.toLowerCase()}`) && !isParent(s.path))
        .map((s) => ({ team: t.name, label: s.name, start: s.start, end: s.end })),
    ),
    workingDays: [...(teams[0]?.workingDays ?? [])],
  };
}

export class SprintCreator {
  private session: Session | undefined;
  /** Raised by each open and cancel: an older read does not open a dialog. */
  private generation = 0;
  private seq = 0;

  constructor(private readonly deps: SprintCreatorDeps) {}

  private refuse(message: string): void {
    this.deps.post({ type: "error", message });
  }

  private close(): void {
    this.session = undefined;
    this.deps.post({ type: "sprintDialog", dialog: null });
  }

  /** The dialog for the cadence's projected sprint that starts on `start`: one read, the iteration tree. */
  async open(cadenceKey: string, start: Day): Promise<void> {
    if (this.deps.writer.busy) return this.refuse("Wait for the current move to finish.");
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const cadence = loaded?.cadences.find((x) => x.key === cadenceKey);
    const run = cadence && sprintRun(cadence, start);
    if (!c || !loaded?.release || !cadence || !run)
      return this.refuse("That sprint is not on the board.");
    const all = this.deps.teams();
    const teams = cadence.teams.flatMap((name) => all.find((t) => t.name === name) ?? []);
    if (teams.length !== cadence.teams.length)
      return this.refuse("That sprint is not on the board.");
    const key = releaseKeyOf(loaded.release);
    const generation = ++this.generation;
    try {
      const root = await withFeature(FEATURE, () =>
        iterationTree(this.deps.gateway, c.org, c.project),
      );
      if (generation !== this.generation) return;
      const siblings = siblingsOf(root, run);
      const drafts = sprintDrafts(run, siblings);
      const context = contextOf(cadence, run, siblings, teams);
      this.session = {
        connection: c,
        key,
        drafts,
        context,
        teams,
        cadenceTeams: cadence.teams,
      };
      this.deps.post({
        type: "sprintDialog",
        dialog: {
          cadence: cadenceKey,
          from: start,
          drafts,
          count: 1,
          min: 1,
          context,
        },
      });
    } catch (e) {
      if (generation === this.generation) this.refuse(messageOf(e));
    }
  }

  /** Closes the dialog, or keeps the one being read from opening; a creation that runs goes on. */
  cancel(): void {
    this.generation++;
    if (this.session) this.close();
  }

  /** "Create": the drafts are checked again, then written. A refusal of a check keeps the dialog open. */
  async create(entries: readonly SprintEntry[]): Promise<void> {
    // A second "Create" while the first writes is told to wait, not that its dialog is old.
    if (this.deps.writer.busy) return this.refuse("Wait for the current move to finish.");
    const session = this.session;
    const c = this.deps.connection();
    const release = this.deps.plan()?.release;
    if (
      !session ||
      !c ||
      !release ||
      c.org !== session.connection.org ||
      c.project !== session.connection.project ||
      releaseKeyOf(release) !== session.key ||
      entries.length > session.drafts.length ||
      entries.some((e, i) => e.iterations.length !== session.drafts[i]?.iterations.length)
    ) {
      this.close();
      return this.refuse(STALE);
    }
    const drafts = entries.map((entry, i): SprintDraft => {
      const own = session.drafts[i] as SprintDraft;
      return {
        ...(entry.start === undefined ? {} : { start: entry.start }),
        ...(entry.end === undefined ? {} : { end: entry.end }),
        iterations: own.iterations.map((iteration, k) => ({
          ...iteration,
          name: entry.iterations[k]?.name ?? "",
        })),
      };
    });
    const plan = planSprints(drafts, session.context);
    if (plan.refusal || plan.steps.length === 0)
      return this.refuse(plan.refusal ?? "Nothing to write.");
    const done = this.deps.writer.hold();
    if (!done) return this.refuse("Wait for the current move to finish.");
    try {
      this.close();
      await this.write(session, plan.title, plan.steps);
    } finally {
      done();
    }
  }

  private async write(session: Session, title: string, steps: SprintStep[]): Promise<void> {
    const { org, project } = session.connection;
    const { gateway } = this.deps;
    const now = this.deps.now?.() ?? Date.now();
    const id = this.deps.newId?.() ?? `sprints-${String(now)}-${String(++this.seq)}`;
    let group = newGroup(id, now, title);
    const idOfTeam = (name: string): string =>
      session.teams.find((t) => t.name === name)?.id ?? name;
    /** The iterations created here, by the planned path. */
    const created = new Map<string, { id: string; path: string }>();
    const denied = new Set<string>();
    let failure: string | undefined;
    const progress = (done: number): void =>
      this.deps.post({
        type: "writeProgress",
        group: id,
        done,
        total: steps.length,
        what: "sprints",
      });
    const record = async (line: string, sprint: SprintWrite): Promise<void> => {
      group = withLine(group, { id: 0, field: "Sprint", old: "", new: line, rev: 0, sprint });
      await this.deps.writer.record(group, session.key);
    };
    progress(0);
    try {
      for (const [index, step] of steps.entries()) {
        const { start, end } = step;
        try {
          if (step.kind === "create") {
            const node = await withFeature(FEATURE, () =>
              createIteration(gateway, org, project, step.parent, { name: step.name, start, end }),
            );
            const path = itemPathOf(node, step.path);
            created.set(step.path, { id: node.identifier, path });
            await record(sprintLine(step), {
              kind: "created",
              path,
              id: node.identifier,
              start,
              end,
            });
          } else if (!denied.has(step.team)) {
            const made = created.get(step.path);
            const identifier = step.id ?? made?.id;
            if (!identifier) throw new Error(`${step.name} was not created`);
            const team = idOfTeam(step.team);
            await withFeature(FEATURE, () =>
              addTeamIteration(gateway, org, project, team, identifier),
            );
            await record(sprintLine(step), {
              kind: "added",
              path: made?.path ?? step.path,
              id: identifier,
              start,
              end,
              team,
            });
          }
        } catch (e) {
          if (step.kind === "add" && isNoTeamWritePermission(e)) denied.add(step.team);
          else {
            failure = isNoIterationPermission(e)
              ? NO_CREATE
              : `${
                  step.kind === "create"
                    ? `Creating ${step.name}`
                    : `Adding ${step.name} to ${step.team}`
                } failed: ${messageOf(e)}`;
            break;
          }
        }
        progress(index + 1);
      }
    } catch (e) {
      failure = messageOf(e);
    }
    const errors = [
      ...[...denied].map(
        (team) => `You need permission to edit ${team}'s settings: its sprints were not added.`,
      ),
      ...(failure ? [failure] : []),
    ];
    if (errors.length > 0) {
      const error = errors.join("\n");
      if (group.lines.length > 0)
        await this.deps.writer.record({ ...group, state: "partly", error }, session.key);
      this.refuse(error);
    }
    await this.finish(session.cadenceTeams.map(idOfTeam));
  }

  /** The writes are over: the sprints are read again, and the page stops saying it writes. */
  private async finish(teamIds: readonly string[]): Promise<void> {
    this.deps.forget(teamIds);
    this.deps.post({ type: "pending", ids: [] });
    await this.deps.reload();
  }

  /** Whether the group holds sprint lines (its Undo is ours). */
  owns(groupId: string): boolean {
    return this.deps.writer.groupById(groupId)?.lines.some((l) => l.sprint) ?? false;
  }

  /** Undo of a creation (FR-013, FR-014): newest first; what stays keeps the group "partly applied". */
  async undo(groupId: string): Promise<void> {
    if (this.deps.writer.busy) return this.refuse("Wait for the current move to finish.");
    const c = this.deps.connection();
    const group = this.deps.writer.groupById(groupId);
    if (!c) return this.refuse("Not connected.");
    if (!group) return this.refuse("That change is no longer in the log.");
    if (group.state === "undone") return;
    const planned = this.deps.plan()?.release;
    if (!planned) return this.refuse("That change is no longer in the log.");
    const release = this.deps.writer.hold();
    if (!release) return this.refuse("Wait for the current move to finish.");
    try {
      await this.takeBack(c, group, releaseKeyOf(planned));
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      release();
    }
  }

  private async takeBack(c: Connection, group: ChangeGroup, key: string): Promise<void> {
    const { gateway } = this.deps;
    const { org, project } = c;
    const names = new Map(this.deps.teams().map((t) => [t.id, t.name]));
    const nameOf = (team: string): string => names.get(team) ?? team;
    let left: ChangeLine[] = [...group.lines];
    const reasons: string[] = [];
    const done = async (lines: readonly ChangeLine[]): Promise<void> => {
      left = left.filter((l) => !lines.includes(l));
      // A group with no lines is pruned from the log: the last save keeps them, as undone.
      if (left.length > 0)
        await this.deps.writer.record({ ...group, lines: left, state: "partly" }, key);
    };
    for (const iteration of sprintIterations(group.lines)) {
      const check = iteration.created ? await this.check(c, iteration, nameOf) : undefined;
      const decision = decideSprintUndo(iteration, check);
      if (decision.action === "keep") reasons.push(decision.reason);
      else if (decision.action === "gone") await done(iteration.lines);
      else if (decision.action === "delete") {
        try {
          await withFeature(FEATURE, () => deleteIteration(gateway, org, project, iteration.path));
          await done(iteration.lines);
        } catch (e) {
          reasons.push(
            isNoIterationPermission(e) ? NO_DELETE : `${iteration.name}: ${messageOf(e)}`,
          );
        }
      } else {
        for (const team of decision.teams) {
          try {
            await withFeature(FEATURE, () =>
              removeTeamIteration(gateway, org, project, team, iteration.id),
            );
          } catch (e) {
            // An iteration that no longer exists is off every team.
            if (!(isAzdoError(e) && e.typeKey === "InvalidTeamSettingsIterationException")) {
              reasons.push(
                isNoTeamWritePermission(e)
                  ? `You need permission to edit ${nameOf(team)}'s settings: ${iteration.name} stays in its sprints.`
                  : `${iteration.name}: ${messageOf(e)}`,
              );
              continue;
            }
          }
          await done(iteration.lines.filter((l) => l.sprint?.team === team));
        }
      }
    }
    const { error: _error, ...rest } = group;
    if (left.length === 0) await this.deps.writer.record({ ...rest, state: "undone" }, key);
    else {
      const error = [...new Set(reasons)].join("\n");
      await this.deps.writer.record({ ...rest, lines: left, state: "partly", error }, key);
      this.refuse(error);
    }
    await this.finish([...new Set(group.lines.flatMap((l) => l.sprint?.team ?? []))]);
  }

  /** The reads right before a delete; one that fails is "unreadable", so the iteration stays. */
  private async check(
    c: Connection,
    iteration: UndoIteration<unknown>,
    nameOf: (team: string) => string,
  ): Promise<IterationCheck> {
    const { gateway } = this.deps;
    const { org, project } = c;
    const unreadable = (): "unreadable" => "unreadable";
    const node = await withFeature(FEATURE, async (): Promise<IterationCheck["node"]> => {
      let found = await readIteration(gateway, org, project, iteration.path);
      if (!found || !sameId(found.identifier, iteration.id)) {
        // Renamed or moved is not gone: look for the identifier in the whole tree.
        const root = await iterationTree(gateway, org, project);
        found = findNode(root, (n) => sameId(n.identifier, iteration.id));
      }
      if (!found) return "gone";
      const start = nearestDay(found.attributes?.startDate);
      const end = nearestDay(found.attributes?.finishDate);
      return {
        id: found.identifier,
        path: itemPathOf(found, iteration.path),
        hasChildren: found.hasChildren,
        ...(start === undefined ? {} : { start }),
        ...(end === undefined ? {} : { end }),
      };
    }).catch(unreadable);
    if (node === "gone") return { node };
    const workItems = await withFeature(FEATURE, () =>
      queryIds(
        gateway,
        org,
        project,
        `SELECT [System.Id] FROM WorkItems WHERE [System.IterationPath] UNDER ${quote(iteration.path)}`,
      ),
    ).then((a) => a.ids.length, unreadable);
    const capacity = await withFeature(FEATURE, () =>
      Promise.all(
        iteration.teams.map(async (team) => {
          const page = await teamCapacity(gateway, org, project, team, iteration.id);
          const has = page.teamMembers.some(
            (m) =>
              (m.daysOff?.length ?? 0) > 0 ||
              (m.activities ?? []).some((a) => (a.capacityPerDay ?? 0) > 0),
          );
          return has ? [nameOf(team)] : [];
        }),
      ),
    ).then((names) => names.flat(), unreadable);
    return { node, workItems, capacity };
  }
}
