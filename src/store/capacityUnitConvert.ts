import { readWorkItems } from "../azdo/batch";
import { patchWorkItem } from "../azdo/endpoints/wit";
import { queryIds } from "../azdo/endpoints/wiql";
import type { Gateway } from "../azdo/gateway";
import { failGroup, newGroup, withLine } from "../core/planner/changes";
import type { CapacityDiff } from "../core/planner/people/memberEdits";
import { nestedReason, nestedSelections, type TeamSprint } from "../core/planner/release";
import { peopleOf } from "../core/planner/people/participation";
import { personKey, tasksQuery } from "../core/planner/people/reads";
import {
  conversionDiffs,
  taskConversions,
  type ConvertDirection,
  type ConvertPage,
  type TaskConversion,
} from "../core/planner/people/unitConversion";
import type { TeamFieldArea } from "../core/planner/query";
import type { ChangeGroup } from "../webview/plannerProtocol";
import { CAPACITY_IN_FLIGHT, type CapacityStore } from "./capacityStore";
import {
  CHANGED_MEANWHILE,
  type ApplyResult,
  type CapacityScope,
  type CapacityWriter,
} from "./capacityWriter";
import { landItem, readerFor } from "./data/readers";

// Convert team capacity between hours and days (048/FR-011): the fresh reads of the picked teams' current and future
// sprints (Capacity pages and Tasks), then the writes: the capacity through the Shared capacity writer (its fresh
// "still the same" test and its Undo), each Task's Remaining Work with `test /rev`. Two Changes groups, because a
// group with capacity lines is undone by the capacity writer only. No `vscode` import.

export interface ConvertTeam {
  id: string;
  name: string;
  areas: readonly TeamFieldArea[];
  /** The team's sprints; only `current` and `future` ones are read. */
  sprints: readonly {
    id: string;
    name: string;
    path: string;
    timeFrame?: "past" | "current" | "future";
  }[];
}

/** What the Task read needs of the process; no `remainingField`: Tasks are not read. */
export interface TaskSetup {
  types: readonly string[];
  removedStates: readonly string[];
  remainingField?: string;
}

export interface ConvertPreview {
  direction: ConvertDirection;
  hoursPerDay: number;
  sprints: { teamId: string; teamName: string; sprintId: string; sprintName: string }[];
  diffs: CapacityDiff[];
  tasks: TaskConversion[];
  remainingField?: string;
  /** Person key → display name, from the pages read. */
  names: Record<string, string>;
  /** Sprints and teams that could not be read ("Team · Sprint" or "Team (work items)"). */
  unread: string[];
  /** Teams left out of every read because they select a sprint and one under it (050/FR-007), with the reason. */
  skipped: string[];
}

export interface ConvertResult {
  capacity: ApplyResult;
  tasksWritten: number;
  /** Task id and reason. */
  taskProblems: string[];
  taskGroup: ChangeGroup;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function pool<T>(items: readonly T[], limit: number, run: (item: T) => Promise<void>) {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) await run(items[next++] as T);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export const titleOf = (what: "capacity" | "Remaining Work", d: ConvertDirection): string =>
  `Convert ${what} to ${d === "toDays" ? "days" : "hours"}`;

export class CapacityUnitConverter {
  constructor(
    private readonly gateway: Gateway,
    private readonly store: CapacityStore,
    private readonly writer: CapacityWriter,
    private readonly opts: { now?: () => number; newId?: () => string } = {},
  ) {}

  /** Fresh reads and the changes; nothing is written. */
  async preview(input: {
    scope: CapacityScope;
    teams: readonly ConvertTeam[];
    tasks: TaskSetup;
    direction: ConvertDirection;
    hoursPerDay: number;
  }): Promise<ConvertPreview> {
    const { scope, direction, hoursPerDay } = input;
    const sprints: ConvertPreview["sprints"] = [];
    const pages: ConvertPage[] = [];
    const names: Record<string, string> = {};
    const unread: string[] = [];
    const skipped: string[] = [];
    const jobs: Promise<void>[] = [];
    const taskReads: { id: number; rev: number; title?: string; remaining?: number }[] = [];
    for (const t of input.teams) {
      const open = t.sprints.filter((s) => s.timeFrame === "current" || s.timeFrame === "future");
      const nested = nestedSelections(
        t.name,
        open.map((s): TeamSprint => ({
          team: t.name,
          path: s.path,
          name: s.name,
          start: 0,
          end: 0,
        })),
      )[0];
      if (nested) {
        skipped.push(nestedReason(nested));
        continue;
      }
      for (const s of open) {
        sprints.push({ teamId: t.id, teamName: t.name, sprintId: s.id, sprintName: s.name });
        jobs.push(
          this.store
            .readFresh(scope, t.id, s.id)
            .then((page) => {
              if (!page.capacity) {
                unread.push(`${t.name} · ${s.name}`);
                return;
              }
              for (const m of page.capacity.teamMembers) {
                const key = personKey(m.teamMember);
                if (key && m.teamMember.displayName) names[key] ??= m.teamMember.displayName;
              }
              pages.push({ teamId: t.id, sprintId: s.id, people: peopleOf(page.capacity) });
            })
            .catch(() => {
              unread.push(`${t.name} · ${s.name}`);
            }),
        );
      }
      const field = input.tasks.remainingField;
      const wiql = field
        ? tasksQuery({
            types: input.tasks.types,
            removedStates: input.tasks.removedStates,
            paths: open.map((s) => s.path),
            areas: t.areas,
          })
        : undefined;
      if (field && wiql)
        jobs.push(
          (async () => {
            const { ids } = await queryIds(this.gateway, scope.org, scope.project, wiql);
            const items = await readWorkItems(this.gateway, scope.org, ids, {
              fields: ["System.Title", field],
            });
            for (const w of items) {
              const v = w.fields[field];
              const title = w.fields["System.Title"];
              taskReads.push({
                id: w.id,
                rev: w.rev,
                ...(typeof title === "string" ? { title } : {}),
                ...(typeof v === "number" ? { remaining: v } : {}),
              });
            }
          })().catch(() => {
            unread.push(`${t.name} (work items)`);
          }),
        );
    }
    await Promise.all(jobs);
    // The order of the teams and sprints as picked, not as answered.
    const order = new Map(sprints.map((s, i) => [`${s.teamId}/${s.sprintId}`, i]));
    pages.sort(
      (a, b) =>
        (order.get(`${a.teamId}/${a.sprintId}`) ?? 0) -
        (order.get(`${b.teamId}/${b.sprintId}`) ?? 0),
    );
    taskReads.sort((a, b) => a.id - b.id);
    return {
      direction,
      hoursPerDay,
      sprints,
      diffs: conversionDiffs(pages, direction, hoursPerDay),
      tasks: taskConversions(taskReads, direction, hoursPerDay),
      ...(input.tasks.remainingField ? { remainingField: input.tasks.remainingField } : {}),
      names,
      unread,
      skipped,
    };
  }

  /** The writes of a preview: the capacity, then the Tasks; each part settles on its own. */
  async apply(input: {
    scope: CapacityScope;
    preview: ConvertPreview;
    onProgress?: () => void;
  }): Promise<ConvertResult> {
    const { scope, preview } = input;
    const now = this.opts.now ?? Date.now;
    const sprintOf = (t: string, id: string) =>
      preview.sprints.find((s) => s.teamId === t && s.sprintId === id);
    const capacity = await this.writer.confirm({
      request: scope,
      diffs: preview.diffs,
      title: titleOf("capacity", preview.direction),
      labels: {
        team: (id) => preview.sprints.find((s) => s.teamId === id)?.teamName ?? id,
        sprint: (t, id) => sprintOf(t, id)?.sprintName ?? id,
        person: (id) => preview.names[id] ?? id,
      },
      onProgress: () => input.onProgress?.(),
    });

    const field = preview.remainingField;
    let group = newGroup(
      this.opts.newId?.() ?? `capacity-unit-${String(now())}`,
      now(),
      titleOf("Remaining Work", preview.direction),
    );
    const problems: string[] = [];
    const lines = new Map<number, ChangeGroup["lines"][number]>();
    if (field) {
      const reader = readerFor(scope.org, this.gateway);
      await pool(preview.tasks, CAPACITY_IN_FLIGHT, async (t) => {
        try {
          const r = await patchWorkItem(this.gateway, scope.org, scope.project, t.id, [
            { op: "test", path: "/rev", value: t.rev },
            { op: "replace", path: `/fields/${field}`, value: t.to },
          ]);
          if (r.ok) {
            landItem(reader, r.item, now());
            lines.set(t.id, {
              id: t.id,
              rev: r.item.rev,
              field,
              old: String(t.from),
              new: String(t.to),
              estimate: { from: t.from, to: t.to },
            });
          } else
            problems.push(
              `#${String(t.id)}: ${r.error.kind === "conflict" ? CHANGED_MEANWHILE : r.error.message}`,
            );
        } catch (e) {
          problems.push(`#${String(t.id)}: ${messageOf(e)}`);
        }
        input.onProgress?.();
      });
    }
    for (const t of preview.tasks) {
      const line = lines.get(t.id);
      if (line) group = withLine(group, line);
    }
    if (problems.length > 0) group = failGroup(group, problems.join("\n"));
    return { capacity, tasksWritten: lines.size, taskProblems: problems, taskGroup: group };
  }
}
