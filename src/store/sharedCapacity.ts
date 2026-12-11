import { peopleOf } from "../core/planner/people/participation";
import type { SplitSprint } from "../core/planner/people/sharedSplit";
import type { Day } from "../core/planner/dates";
import type {
  ApplyPreview,
  ApplyResult,
  ChangeGroup,
  PlannerHostMessage,
  SharedData,
  SharedEdits,
} from "../webview/plannerProtocol";
import type { CapacityStore } from "./capacityStore";
import type { CapacityWriter } from "./capacityWriter";
import type { SharedBase } from "./plannerStore";

// The host side of Shared capacity (045/FR-011–FR-013): the data of the screen, the Apply preview kept until it
// is confirmed or cancelled, and the writes. Not tied to the plan lock: these are Team Sprint capacity writes, not
// work item writes (plan, Constitution III: the preview and the conflict test are the guard). No `vscode` import.

export interface SharedCapacityDeps {
  base: () => SharedBase | undefined;
  store: CapacityStore;
  writer: CapacityWriter;
  /** Records a group in the planner's Changes log (posts the update). */
  record: (group: ChangeGroup) => Promise<void>;
  group: (id: string) => ChangeGroup | undefined;
  post: (message: PlannerHostMessage) => void;
  /** The planner teams' members: team id → person keys (the people with no entry yet, FR-004, FR-020). */
  /** After a write: the held capacity reads are forgotten and the planner's capacity is read again. */
  afterWrite?: () => void;
  members?: (
    request: SharedBase["request"],
    teamIds: string[],
  ) => Promise<Record<string, string[]>>;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class SharedCapacity {
  private pending: ApplyPreview | undefined;

  constructor(private readonly deps: SharedCapacityDeps) {}

  /** `sharedNeeded`: the capacities (held reads), the past ones when asked, the demand and the sprints. */
  async data(past: boolean): Promise<void> {
    const base = this.deps.base();
    if (!base) return;
    try {
      const teamIds = [...new Set(base.sprints.map((s) => s.teamId))];
      const teams = teamIds.map((id) => ({
        id,
        name: base.sprints.find((s) => s.teamId === id)?.teamName ?? id,
        areas: [],
        pages: base.sprints
          .filter((s) => s.teamId === id && !s.leftOut)
          .map((s) => ({ id: s.sprintId })),
        taskPaths: [],
        pastPaths: [],
      }));
      const read = await this.deps.store.read({ ...base.request, teams });
      const data: SharedData = {
        capacities: [],
        pastCapacities: [],
        demand: [],
        sprints: [...base.sprints, ...(base.after ?? [])].map(({ path: _path, ...s }) => s),
        teamDaysOff: [],
      };
      const members = await this.deps.members?.(base.request, teamIds).catch(() => undefined);
      if (members) data.members = members;
      for (const s of base.sprints) {
        if (s.leftOut) continue;
        const page = read.pages.get(`${s.teamId}/${s.sprintId}`);
        data.capacities.push({
          teamId: s.teamId,
          sprintId: s.sprintId,
          start: s.start,
          end: s.end,
          people: peopleOf(page?.capacity),
        });
        data.demand.push({
          teamId: s.teamId,
          sprintId: s.sprintId,
          items: base.itemsOf(s.teamName, s.path),
        });
        if (page?.teamDaysOff?.length)
          data.teamDaysOff.push({ teamId: s.teamId, sprintId: s.sprintId, days: page.teamDaysOff });
      }
      if (past) {
        for (const id of new Set(base.past.map((s) => s.teamId))) {
          const rows = base.past.filter((s) => s.teamId === id);
          const answers = await this.deps.store.readPast(
            base.request,
            id,
            rows.map((s) => s.sprintId),
          );
          for (const s of rows) {
            const a = answers.get(s.sprintId);
            if (a)
              data.pastCapacities.push({
                teamId: id,
                sprintId: s.sprintId,
                start: s.start,
                end: s.end,
                people: peopleOf(a),
              });
          }
        }
      }
      this.deps.post({ type: "sharedData", ...data });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }

  /** `applyShared`: fresh reads and the diffs; nothing is written. The preview is kept for `confirm`. */
  async preview(edits: SharedEdits): Promise<void> {
    const base = this.deps.base();
    if (!base) return;
    this.pending = undefined;
    try {
      const byTeam = (teamId: string) =>
        base.sprints.filter((s) => s.teamId === teamId).map((s) => s.sprintId);
      const sprints: SplitSprint[] = base.sprints.map((s) => ({
        teamId: s.teamId,
        sprintId: s.sprintId,
        start: s.start,
        end: s.end,
        people: {},
        workingDays: s.workingDays,
        items: base.itemsOf(s.teamName, s.path),
        ...(s.leftOut ? { leftOut: s.leftOut } : {}),
      }));
      const preview = await this.deps.writer.preview({
        request: base.request,
        sprints,
        periods: edits.periods,
        today: base.today,
        to: Math.max(...base.sprints.map((s) => s.end), base.today) as Day,
        ...(base.demandKind ? { demandKind: base.demandKind } : {}),
        // Join and leave change who takes part (FR-018) on top of the fresh read.
        ...(edits.join.length + edits.leave.length > 0
          ? {
              membership: {
                edits: { join: edits.join, leave: edits.leave },
                sprintIds: byTeam,
              },
            }
          : {}),
      });
      this.pending = preview;
      this.deps.post({ type: "applyPreview", ...preview });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }

  cancel(): void {
    this.pending = undefined;
  }

  /** `confirmApply`: writes the changed diffs, records the group and answers `applyResult`. */
  async confirm(): Promise<void> {
    const base = this.deps.base();
    const preview = this.pending;
    if (!base || !preview) return;
    this.pending = undefined;
    try {
      const r = await this.deps.writer.confirm({
        request: base.request,
        diffs: preview.diffs,
        labels: {
          team: (id) => base.sprints.find((s) => s.teamId === id)?.teamName ?? id,
          sprint: (t, id) =>
            base.sprints.find((s) => s.teamId === t && s.sprintId === id)?.name ?? id,
          person: base.personName,
        },
      });
      if (r.group.lines.length > 0) await this.deps.record(r.group);
      if (r.written.length > 0) this.deps.afterWrite?.();
      const result: ApplyResult = {
        written: r.written,
        conflicts: r.conflicts,
        failed: r.failed,
        forbidden: r.leftOut,
      };
      this.deps.post({ type: "applyResult", ...result });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }

  /** Whether the group holds capacity lines (its Undo is ours). */
  owns(groupId: string): boolean {
    return this.deps.group(groupId)?.lines.some((l) => l.capacity) ?? false;
  }

  /** Undo of a capacity group: `before` back where the capacity still is `after`. */
  async undo(groupId: string): Promise<void> {
    const base = this.deps.base();
    const group = this.deps.group(groupId);
    if (!base || !group) return;
    try {
      const r = await this.deps.writer.undo(base.request, group);
      await this.deps.record(r.group);
      if (r.group.error) this.deps.post({ type: "error", message: r.group.error });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }
}
