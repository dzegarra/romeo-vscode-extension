import { peopleOf } from "../core/planner/people/participation";
import { personKey } from "../core/team/daysOff";
import type { EditSprint } from "../core/planner/people/memberEdits";
import type {
  ApplyPreview,
  ApplyResult,
  ChangeGroup,
  PlannerHostMessage,
  SharedData,
  SharedEdits,
} from "../webview/plannerProtocol";
import type { SharedSettings } from "../core/planner/people/settings";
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
  /** `planner.repeatModifier`, read now (FR-021). */
  settings: () => SharedSettings;
  /** After a write: the held capacity reads are forgotten and the planner's capacity is read again. */
  afterWrite?: () => void;
  /** The planner teams' members: team id → person keys (the people with no entry yet, FR-004, FR-020), and their names. */
  members?: (
    request: SharedBase["request"],
    teamIds: string[],
  ) => Promise<{ members: Record<string, string[]>; names: Record<string, string> }>;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class SharedCapacity {
  private pending: ApplyPreview | undefined;
  /** The screen asked for its data once: a settings change sends it again. */
  private requested = false;

  constructor(private readonly deps: SharedCapacityDeps) {}

  /** `sharedNeeded`: the capacities (held reads), the sprints, the members and the two settings (FR-021). */
  async data(): Promise<void> {
    this.requested = true;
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
        sprints: [...base.sprints, ...(base.after ?? [])].map(({ path: _path, ...s }) => s),
        teamDaysOff: [],
        units: base.units,
        dailyTarget: base.units.dailyTarget,
        ...this.deps.settings(),
      };
      const members = await this.deps.members?.(base.request, teamIds).catch(() => undefined);
      if (members) data.members = members.members;
      // Names for the people the planner has none for: the members with no entry show their name, not their id.
      const names: Record<string, string> = { ...members?.names };
      for (const s of base.sprints) {
        if (s.leftOut) continue;
        const page = read.pages.get(`${s.teamId}/${s.sprintId}`);
        for (const m of page?.capacity?.teamMembers ?? []) {
          const key = personKey(m.teamMember);
          if (key && m.teamMember.displayName) names[key] ??= m.teamMember.displayName;
        }
        data.capacities.push({
          teamId: s.teamId,
          sprintId: s.sprintId,
          start: s.start,
          end: s.end,
          people: peopleOf(page?.capacity),
        });
        if (page?.teamDaysOff?.length)
          data.teamDaysOff.push({ teamId: s.teamId, sprintId: s.sprintId, days: page.teamDaysOff });
      }
      if (Object.keys(names).length > 0) data.names = names;
      this.deps.post({ type: "sharedData", ...data });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }

  /** A change of the two settings (FR-021): the screen, if it was opened, gets its data again. */
  settingsChanged(): Promise<void> {
    return this.requested ? this.data() : Promise.resolve();
  }

  /** `applyShared`: fresh reads and the diffs; nothing is written. The preview is kept for `confirm`. */
  async preview(edits: SharedEdits): Promise<void> {
    const base = this.deps.base();
    // The Apply dialog waits for a preview or an error: it is told why there is none.
    if (!base) {
      this.deps.post({ type: "error", message: "Save could not start: the plan is not loaded." });
      return;
    }
    this.pending = undefined;
    try {
      const byTeam = (teamId: string) =>
        base.sprints.filter((s) => s.teamId === teamId).map((s) => s.sprintId);
      const sprints: EditSprint[] = base.sprints.map((s) => ({
        teamId: s.teamId,
        sprintId: s.sprintId,
        start: s.start,
        end: s.end,
        people: {},
        workingDays: s.workingDays,
        ...(s.leftOut ? { leftOut: s.leftOut } : {}),
      }));
      const preview = await this.deps.writer.preview({
        request: base.request,
        sprints,
        edits: { hours: edits.hours, daysOff: edits.daysOff },
        today: base.today,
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
        onProgress: (d) =>
          this.deps.post({
            type: "applyProgress",
            teamId: d.teamId,
            sprintId: d.sprintId,
            personId: d.personId,
          }),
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
