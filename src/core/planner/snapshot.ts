// The plan as the page takes it (webview/plannerProtocol.ts): plain data, spans in whole days
// `[Day, Day]` (inclusive) where the core's are half-open `[from, to)`. Pure.
import type {
  Level,
  Levels,
  PlanCategory,
  PlanSnapshot,
  PlanType,
} from "../../webview/plannerProtocol";
import type { AddedField } from "../find/filterFields";
import type { FilterValues, TypesWith } from "../find/filters";
import type { Cadence, SprintOverlap } from "./cadences";
import type { PlannerLevel, PlannerLevels } from "./levels";
import type { PlannerModel } from "./model";
import type { Release } from "./release";

const toLevel = (l: PlannerLevel, rank: number): Level => ({
  id: l.id,
  name: l.name,
  rank,
  types: [...l.types],
});

/** The levels with their rank (0 is the highest portfolio level; the requirement level comes last). */
export function toProtocolLevels(levels: PlannerLevels): Levels {
  const rank = (id: string): number =>
    Math.max(
      0,
      levels.portfolio.findIndex((l) => l.id === id),
    );
  return {
    requirement: levels.requirement
      ? toLevel(levels.requirement, levels.portfolio.length)
      : { id: "", name: "", rank: levels.portfolio.length, types: [] },
    ...(levels.card ? { card: toLevel(levels.card, rank(levels.card.id)) } : {}),
    ...(levels.group ? { group: toLevel(levels.group, rank(levels.group.id)) } : {}),
    portfolio: levels.portfolio.map((l, i) => toLevel(l, i)),
  };
}

const categoryOf = (i: Pick<PlannerModel["items"][number], "tone" | "open">): PlanCategory =>
  i.tone === "done" ? "Completed" : i.tone === "committed" ? "InProgress" : "Proposed";

export function toPlanSnapshot(input: {
  /** The process's types: colour, icon and states of those the items use. */
  types?: readonly {
    name: string;
    color?: string;
    icon?: string;
    states?: readonly { name: string; color?: string }[];
  }[];
  typesWith?: TypesWith;
  /** The added filter fields (062/FR-021) and, by item id, their values. */
  addedFields?: readonly AddedField[];
  fieldValues?: ReadonlyMap<number, NonNullable<FilterValues["fields"]>>;
  release?: Release;
  levels: PlannerLevels;
  cadences: readonly Cadence[];
  overlaps?: readonly SprintOverlap[];
  model: Pick<PlannerModel, "items">;
}): PlanSnapshot {
  const used = new Set(input.model.items.map((i) => i.type));
  const types: PlanType[] = (input.types ?? [])
    .filter((t) => used.has(t.name))
    .map((t) => ({
      name: t.name,
      color: t.color ?? "",
      icon: t.icon ?? "",
      ...(t.states?.length
        ? { states: t.states.map((s) => ({ name: s.name, color: s.color ?? "" })) }
        : {}),
    }));
  return {
    ...(input.release ? { release: input.release } : {}),
    ...(types.length > 0 ? { types } : {}),
    ...(input.typesWith ? { typesWith: input.typesWith } : {}),
    ...(input.addedFields?.length ? { addedFields: [...input.addedFields] } : {}),
    levels: toProtocolLevels(input.levels),
    cadences: input.cadences.map((c) => ({
      key: c.key,
      teams: [...c.teams],
      sprints: c.sprints.map((s) => ({
        name: s.label,
        start: s.start,
        end: s.end,
        ...(s.projected ? { projected: true as const } : {}),
        ...(s.names
          ? { teamNames: Object.fromEntries(s.members.map((m) => [m.team, m.name])) }
          : {}),
        ...(s.members.length > 0
          ? { teamPaths: Object.fromEntries(s.members.map((m) => [m.team, m.path])) }
          : {}),
      })),
    })),
    ...(input.overlaps && input.overlaps.length > 0
      ? { overlaps: input.overlaps.map((o) => ({ ...o, others: [...o.others] })) }
      : {}),
    items: input.model.items.map((i) => ({
      id: i.id,
      rev: i.rev,
      title: i.title,
      type: i.type,
      state: i.state,
      ...(input.fieldValues?.has(i.id) ? { fields: input.fieldValues.get(i.id)! } : {}),
      ...(i.tags?.length ? { tags: [...i.tags] } : {}),
      category: categoryOf(i),
      level: i.level,
      ...(i.team === undefined ? {} : { lane: i.team }),
      ...(i.from === undefined || i.to === undefined
        ? {}
        : { span: [i.from, i.to - 1] as [number, number] }),
      ...(i.wholeRelease ? { wholeRelease: true as const } : {}),
      ...(i.outside ? { outside: true as const } : {}),
      iterationPath: i.iterationPath,
      tone: i.tone,
      ...(i.effort === undefined ? {} : { effort: i.effort }),
      ...(i.parentId === undefined ? {} : { parentId: i.parentId }),
      ...(i.assignee ? { assignee: i.assignee } : {}),
      badges: [...i.badges],
      ...(i.predecessorIds.length > 0 ? { predecessorIds: [...i.predecessorIds] } : {}),
      ...(i.successorIds.length > 0 ? { successorIds: [...i.successorIds] } : {}),
      ...(i.relatedIds?.length ? { relatedIds: [...i.relatedIds] } : {}),
    })),
  };
}
