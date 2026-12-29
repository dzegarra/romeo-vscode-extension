import { descriptorOf } from "../core/avatars/descriptor";
import { peopleOf } from "../core/planner/people/participation";
import { personKey } from "../core/team/daysOff";
import type {
  CapacityPerson,
  EditSprint,
  TeamSprintRead,
} from "../core/planner/people/memberEdits";
import type {
  ChangeGroup,
  PlannerHostMessage,
  SharedData,
  SharedEdits,
} from "../webview/plannerProtocol";
import type { SharedSettings } from "../core/planner/people/settings";
import type { CapacityStore } from "./capacityStore";
import type { CapacityWriter } from "./capacityWriter";
import type { SharedBase } from "./plannerStore";
import type { SharedBase as WriteBase } from "../core/planner/people/sharedWrite";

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
  /** After a write or an Undo (the fresh pages are held): the planner's capacity is rebuilt from them, no request. */
  afterWrite?: () => void;
  /** One planner team's members: person keys (the people with no entry yet, FR-004, FR-020), and their names. */
  members?: (request: SharedBase["request"], teamId: string) => Promise<TeamMembers>;
}

export interface TeamMembers {
  members: string[];
  names: Record<string, string>;
  photos?: Record<string, string>;
}

/** The group's title (051/FR-014): the person, team and sprint of the write; fewer parts when it spans several. */
function titleOf(
  edits: SharedEdits,
  base: SharedBase,
  personName: (key: string) => string,
): string {
  const people = new Set([
    ...Object.keys(edits.hours),
    ...Object.keys(edits.daysOff),
    ...Object.keys(edits.copyDaysOff ?? {}),
    ...edits.join.map((e) => e.personId),
    ...edits.leave.map((e) => e.personId),
  ]);
  const keys = new Set(Object.values(edits.hours).flatMap((b) => Object.keys(b)));
  const parts: string[] = [];
  const [only] = [...people];
  if (people.size === 1 && only) parts.push(personName(only));
  else if (people.size > 1) parts.push(`${people.size} people`);
  const found = [...keys].flatMap((k) => {
    const [t, sp] = k.split("/");
    const s = base.sprints.find((x) => x.teamId === t && x.sprintId === sp);
    return s ? [s] : [];
  });
  const teams = [...new Set(found.map((s) => s.teamName))];
  if (teams.length === 1 && teams[0]) parts.push(teams[0]);
  const [first] = found;
  if (found.length === 1 && first) parts.push(first.name);
  else if (found.length > 1) parts.push(`${found.length} sprints`);
  return parts.length > 0 ? `Capacity · ${parts.join(" · ")}` : "Capacity";
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class SharedCapacity {
  /** The screen asked for its data once: a settings change sends it again. */
  private requested = false;
  /** The names last sent to the screen: for the people the planner has none for (no capacity entry yet). */
  private names: Readonly<Record<string, string>> = {};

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
        sprints: [
          ...base.sprints,
          ...(base.after ?? []).map((s) => ({ ...s, afterRelease: true as const })),
        ].map(({ path: _path, ...s }) => s),
        teamDaysOff: [],
        units: base.units,
        dailyTarget: base.units.dailyTarget,
        ...this.deps.settings(),
      };
      // Names for the people the planner has none for: the members with no entry show their name, not their id.
      const names: Record<string, string> = {};
      const photos: Record<string, string> = {};
      const membersOf = this.deps.members;
      if (membersOf) {
        // Team by team (060/FR-010): a team whose read fails is absent, not empty.
        const members: Record<string, string[]> = {};
        await Promise.all(
          teamIds.map(async (id) => {
            const team = await membersOf(base.request, id).catch(() => undefined);
            if (!team) return;
            members[id] = team.members;
            Object.assign(names, team.names);
            Object.assign(photos, team.photos);
          }),
        );
        data.members = members;
      }
      for (const s of base.sprints) {
        if (s.leftOut) continue;
        const page = read.pages.get(`${s.teamId}/${s.sprintId}`);
        for (const m of page?.capacity?.teamMembers ?? []) {
          const key = personKey(m.teamMember);
          if (key && m.teamMember.displayName) names[key] ??= m.teamMember.displayName;
          const photo = descriptorOf(m.teamMember);
          if (key && photo) photos[key] ??= photo;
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
      if (Object.keys(photos).length > 0) data.photos = photos;
      this.names = names;
      this.deps.post({ type: "sharedData", ...data });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }

  /** A change of the two settings (FR-021): the screen, if it was opened, gets its data again. */
  settingsChanged(): Promise<void> {
    return this.requested ? this.data() : Promise.resolve();
  }

  /**
   * `writeShared` (051/FR-010, FR-011): one write. Fresh reads of the touched Team Sprint capacities, the people
   * changed meanwhile are not written, the rest are; the pages go into the cache (`hold`), the planner's capacity
   * is rebuilt from them (no reload), the group is recorded and `sharedWritten` answers.
   */
  async write(seq: number, edits: SharedEdits, held: WriteBase): Promise<void> {
    const base = this.deps.base();
    if (!base) {
      this.deps.post({ type: "error", message: "Save could not start: the plan is not loaded." });
      return;
    }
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
      const teamName = (id: string) => base.sprints.find((s) => s.teamId === id)?.teamName ?? id;
      const sprintName = (t: string, id: string) =>
        base.sprints.find((s) => s.teamId === t && s.sprintId === id)?.name ?? id;
      // `base.personName` answers the key itself for a person it does not know.
      const personName = (key: string): string => {
        const known = base.personName(key);
        return known === key ? (this.names[key] ?? key) : known;
      };
      const r = await this.deps.writer.write({
        request: base.request,
        sprints,
        edits,
        base: held,
        today: base.today,
        title: titleOf(edits, base, personName),
        labels: { team: teamName, sprint: sprintName, person: personName },
        ...(edits.join.length + edits.leave.length > 0
          ? { membership: { edits: { join: edits.join, leave: edits.leave }, sprintIds: byTeam } }
          : {}),
      });
      for (const p of r.pages) this.deps.store.hold(base.request, p.teamId, p.sprintId, p.page);
      if (r.group.lines.length > 0) await this.deps.record(r.group);
      if (r.pages.length > 0) this.deps.afterWrite?.();
      const written: string[] = [];
      const conflicts: { key: string; now: CapacityPerson }[] = [];
      const failed: { key: string; message: string }[] = [];
      for (const [key, o] of Object.entries(r.results)) {
        if (o.status === "written") written.push(key);
        else if (o.status === "conflict") conflicts.push({ key, now: o.now });
        else failed.push({ key, message: o.message });
      }
      const capacities: TeamSprintRead[] = r.pages.flatMap((p) => {
        const s = base.sprints.find((x) => x.teamId === p.teamId && x.sprintId === p.sprintId);
        return s
          ? [
              {
                teamId: p.teamId,
                sprintId: p.sprintId,
                start: s.start,
                end: s.end,
                people: peopleOf(p.page.capacity),
              },
            ]
          : [];
      });
      this.deps.post({ type: "sharedWritten", seq, written, conflicts, failed, capacities });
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
      // The view shows the restored values without a full reload (FR-014): the pages held, capacity rebuilt.
      for (const p of r.pages) this.deps.store.hold(base.request, p.teamId, p.sprintId, p.page);
      if (r.restored.length > 0) this.deps.afterWrite?.();
      if (r.group.error) this.deps.post({ type: "error", message: r.group.error });
    } catch (e) {
      this.deps.post({ type: "error", message: messageOf(e) });
    }
  }
}
