import { readWorkItems } from "../azdo/batch";
import { patchWorkItem } from "../azdo/endpoints/wit";
import { withFeature } from "../azdo/feature";
import type { Gateway } from "../azdo/gateway";
import { dayToIso } from "../core/planner/dates";
import {
  failGroup,
  groupsFor,
  newGroup,
  pruneLog,
  recordGroup,
  releaseKey,
  withLine,
  type ChangeLog,
} from "../core/planner/changes";
import { dropTarget } from "../core/planner/drop";
import { ITERATION_FIELD, planMove, type MoveItem, type MoveTask } from "../core/planner/move";
import { advance, pendingIds, writingOf, type PendingMove } from "../core/planner/pending";
import type { Release, TeamSprint } from "../core/planner/release";
import { afterUndo, conflictLine, planUndo, type UndoOutcome } from "../core/planner/undo";
import type { WritePlan } from "../core/planner/writes";
import type { DateRange } from "../core/sprints/workingDays";
import type { ProcessModel } from "../core/process/model";
import type {
  ChangeGroup,
  Day,
  MoveDialogData,
  PlannerHostMessage,
} from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import type { Storage } from "./timelineStore";

// The writes of the Release planner (032, FR-012 to FR-016): one action at a time (a second one while one runs
// is refused), each PATCH with `test /rev`, every answered write recorded in the change log of the release
// (`globalState`) before the next starts, and the plan read again at the end. The host re-checks every drop:
// the page is only asked to draw (constitution III). No `vscode` import.

const FEATURE = "releasePlanner";
export const CHANGES_KEY = "romeo-azdo.planner.changes";
const CHILD_FIELDS = [
  "System.Title",
  "System.WorkItemType",
  "System.State",
  "System.IterationPath",
];

export interface PlannerWriterDeps {
  gateway: Gateway;
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  /** The plan on screen. */
  plan: () => LoadedPlan | undefined;
  process: () => Promise<ProcessModel>;
  /** The lane team's working days and the days off of the sprint (team settings, cached); none: the defaults. */
  teamDays?: (
    team: string,
    sprintPath: string,
  ) => Promise<{ workingDays: string[]; daysOff: DateRange[] } | undefined>;
  /** `globalState`: the change log of every release. */
  storage: Storage;
  /** Reads the plan again after a write (the disk cache keeps what did not change). */
  reload: () => Promise<void>;
  post: (message: PlannerHostMessage) => void;
  now?: () => number;
  newId?: () => string;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const idOf = (url: string): number | undefined => {
  const n = Number(/(\d+)\/?$/.exec(url)?.[1]);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

/** The key of a release in the change log. */
export function releaseKeyOf(release: Release): string {
  return release.kind === "node"
    ? releaseKey({ path: release.path })
    : releaseKey({ start: dayToIso(release.start), end: dayToIso(release.end) });
}

/** Every sprint of the plan, real and projected, for the drop check: projected ones per team of their cadence. */
export function planSprints(plan: LoadedPlan): TeamSprint[] {
  return plan.cadences.flatMap((c) =>
    c.sprints.flatMap((s) =>
      s.projected
        ? c.teams.map((team) => ({
            team,
            path: "",
            name: s.label,
            start: s.start,
            end: s.end,
            projected: true as const,
          }))
        : s.members,
    ),
  );
}

interface Awaiting {
  plan: WritePlan;
  key: string;
  moves: PendingMove[];
}

export class PlannerWriter {
  private running = false;
  private awaiting: Awaiting | undefined;
  private readonly now: () => number;
  private seq = 0;

  constructor(private readonly deps: PlannerWriterDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** A write is running or a move waits for its confirmation. */
  get busy(): boolean {
    return this.running || this.awaiting !== undefined;
  }

  /** The change log of the release on screen, newest first. */
  changes(): ChangeGroup[] {
    const release = this.deps.plan()?.release;
    return release ? groupsFor(this.log(), releaseKeyOf(release), this.now()) : [];
  }

  private log(): ChangeLog {
    return this.deps.storage.get<ChangeLog>(CHANGES_KEY) ?? {};
  }

  private async save(key: string, group: ChangeGroup): Promise<void> {
    await this.deps.storage.update(
      CHANGES_KEY,
      pruneLog(recordGroup(this.log(), key, group, this.now()), this.now()),
    );
    this.deps.post({ type: "changes", groups: this.changes() });
  }

  private refuse(message: string): void {
    this.deps.post({ type: "error", message });
  }

  /** A drop of the page: checked again here on the plan on screen, then written or put to the dialog. */
  async drop(id: number, lane: string, day: Day): Promise<void> {
    if (this.busy) return this.refuse("Wait for the current move to finish.");
    const c = this.deps.connection();
    const loaded = this.deps.plan();
    const release = loaded?.release;
    const item = loaded?.snapshot.items.find((i) => i.id === id);
    if (!c || !loaded || !release || !item) return this.refuse("That item is not on the board.");
    if (item.level !== "requirement" && item.level !== "bug")
      return this.refuse("Only requirements and bugs can be moved.");
    const outside = loaded.model.items.find((i) => i.id === id)?.outside;
    const input = {
      lane,
      sprints: planSprints(loaded),
      day,
      item,
      ...(outside ? { outside } : {}),
    };
    let target = dropTarget(input);
    if (target.sprint && !target.sprint.projected && this.deps.teamDays) {
      const days = await this.deps.teamDays(lane, target.sprint.path).catch(() => undefined);
      if (days) target = dropTarget({ ...input, ...days });
    }
    if (target.refused || !target.sprint) return this.refuse(target.refused ?? "Not a sprint.");
    this.running = true;
    try {
      const process = await this.deps.process();
      const fresh = await this.readMove(c, loaded, id);
      if (!fresh) return this.refuse(`#${String(id)} could not be read.`);
      const plan = planMove({
        process,
        item: fresh.item,
        tasks: fresh.tasks,
        target: { path: target.sprint.path, name: target.sprint.name },
        ...(loaded.levels.task?.name ? { childName: loaded.levels.task.name } : {}),
      });
      if (plan.refusal || plan.steps.length === 0)
        return this.refuse(plan.refusal ?? "Nothing to write.");
      const moves = plan.steps.map((s) => ({ id: s.line.id, path: s.line.new }));
      const key = releaseKeyOf(release);
      if (plan.needsDialog && plan.dialog) {
        this.awaiting = { plan, key, moves };
        const dialog: MoveDialogData = {
          itemId: plan.dialog.itemId,
          title: plan.dialog.title,
          lines: plan.dialog.lines,
        };
        this.deps.post({ type: "moveDialog", dialog });
        return;
      }
      await this.execute({ plan, key, moves });
    } catch (e) {
      this.refuse(messageOf(e));
    } finally {
      this.running = false;
    }
  }

  async confirm(): Promise<void> {
    const waiting = this.awaiting;
    if (!waiting || this.running) return;
    this.awaiting = undefined;
    this.deps.post({ type: "moveDialog", dialog: null });
    this.running = true;
    try {
      await this.execute(waiting);
    } finally {
      this.running = false;
    }
  }

  cancel(): void {
    if (!this.awaiting) return;
    this.awaiting = undefined;
    this.deps.post({ type: "moveDialog", dialog: null });
  }

  /** The item and its child Tasks, read just before the move (never from the plan on screen). */
  private async readMove(
    c: Connection,
    loaded: LoadedPlan,
    id: number,
  ): Promise<{ item: MoveItem; tasks: MoveTask[] } | undefined> {
    const { gateway } = this.deps;
    const [head] = await readWorkItems(gateway, c.org, [id], { expand: "relations" });
    if (!head) return undefined;
    const childIds = (head.relations ?? [])
      .filter((r) => r.rel === "System.LinkTypes.Hierarchy-Forward")
      .flatMap((r) => idOf(r.url) ?? []);
    const children = await readWorkItems(gateway, c.org, childIds, { fields: CHILD_FIELDS });
    const tasks = (loaded.levels.task?.types ?? []).map((t) => t.toLowerCase());
    const text = (f: Record<string, unknown>, name: string): string => {
      const v = f[name];
      return typeof v === "string" ? v : "";
    };
    const read = (w: { id: number; rev: number; fields: Record<string, unknown> }): MoveItem => ({
      id: w.id,
      rev: w.rev,
      type: text(w.fields, "System.WorkItemType"),
      state: text(w.fields, "System.State"),
      iterationPath: text(w.fields, ITERATION_FIELD),
    });
    return {
      item: read(head),
      tasks: children
        .filter((w) => tasks.includes(text(w.fields, "System.WorkItemType").toLowerCase()))
        .map((w) => ({ ...read(w), title: text(w.fields, "System.Title") })),
    };
  }

  /** Runs the steps in order; the caller holds `running`. A step that fails stops the rest. */
  private async execute(work: Awaiting): Promise<void> {
    const c = this.deps.connection();
    if (!c) return this.refuse("Not connected.");
    const { plan, key } = work;
    const id = this.deps.newId?.() ?? `${String(this.now())}-${String(++this.seq)}`;
    let group = newGroup(id, this.now(), plan.title);
    let info = writingOf(plan, work.moves);
    this.deps.post({ type: "pending", ids: [...pendingIds(info)] });
    this.deps.post({ type: "writeProgress", group: id, done: 0, total: info.total });
    let error: string | undefined;
    try {
      for (const step of plan.steps) {
        const result = await withFeature(FEATURE, () =>
          patchWorkItem(this.deps.gateway, c.org, c.project, step.request.id, step.request.ops),
        );
        if (!result.ok) {
          error =
            result.error.kind === "conflict"
              ? conflictLine(step.request.id)
              : `#${String(step.request.id)}: ${result.error.message}`;
          break;
        }
        group = withLine(group, { ...step.line, rev: result.item.rev });
        await this.save(key, group);
        info = advance(info);
        this.deps.post({ type: "pending", ids: [...pendingIds(info)] });
        this.deps.post({ type: "writeProgress", group: id, done: info.done, total: info.total });
      }
    } catch (e) {
      error = messageOf(e);
    }
    if (error) {
      group = failGroup(group, error);
      if (group.lines.length > 0) await this.save(key, group);
      this.refuse(error);
    }
    this.deps.post({ type: "pending", ids: [] });
    await this.deps.reload();
  }

  /** Puts a group back: one PATCH per item, tested against the revision of our own write (FR-014). */
  async undo(groupId: string): Promise<void> {
    if (this.busy) return this.refuse("Wait for the current move to finish.");
    const c = this.deps.connection();
    const release = this.deps.plan()?.release;
    if (!c || !release) return this.refuse("Not connected.");
    const key = releaseKeyOf(release);
    const group = this.changes().find((g) => g.id === groupId);
    if (!group) return this.refuse("That change is no longer in the log.");
    const writes = planUndo(group);
    if (writes.length === 0) return;
    this.running = true;
    const outcomes: UndoOutcome[] = [];
    try {
      this.deps.post({ type: "pending", ids: writes.map((w) => w.id) });
      for (const w of writes) {
        try {
          const result = await withFeature(FEATURE, () =>
            patchWorkItem(this.deps.gateway, c.org, c.project, w.id, w.ops),
          );
          outcomes.push(
            result.ok
              ? { id: w.id, result: "ok" }
              : result.error.kind === "conflict"
                ? { id: w.id, result: "conflict" }
                : { id: w.id, result: "refused", message: result.error.message },
          );
        } catch (e) {
          outcomes.push({ id: w.id, result: "refused", message: messageOf(e) });
        }
      }
      const after = afterUndo(group, outcomes);
      await this.save(key, after);
      if (after.error) this.refuse(after.error);
      this.deps.post({ type: "pending", ids: [] });
      await this.deps.reload();
    } finally {
      this.running = false;
    }
  }
}
