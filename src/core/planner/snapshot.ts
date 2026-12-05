// The plan as the page takes it (webview/plannerProtocol.ts): plain data, spans in whole days
// `[Day, Day]` (inclusive) where the core's are half-open `[from, to)`. Pure.
import type { Level, Levels, PlanSnapshot } from "../../webview/plannerProtocol";
import type { Cadence } from "./cadences";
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

export function toPlanSnapshot(input: {
  release?: Release;
  levels: PlannerLevels;
  cadences: readonly Cadence[];
  model: Pick<PlannerModel, "items">;
}): PlanSnapshot {
  return {
    ...(input.release ? { release: input.release } : {}),
    levels: toProtocolLevels(input.levels),
    cadences: input.cadences.map((c) => ({
      key: c.key,
      teams: [...c.teams],
      sprints: c.sprints.map((s) => ({
        name: s.label,
        start: s.start,
        end: s.end,
        ...(s.projected ? { projected: true as const } : {}),
      })),
    })),
    items: input.model.items.map((i) => ({
      id: i.id,
      rev: i.rev,
      level: i.level,
      ...(i.team === undefined ? {} : { lane: i.team }),
      ...(i.from === undefined || i.to === undefined
        ? {}
        : { span: [i.from, i.to - 1] as [number, number] }),
      iterationPath: i.iterationPath,
      tone: i.tone,
      ...(i.effort === undefined ? {} : { effort: i.effort }),
      ...(i.parentId === undefined ? {} : { parentId: i.parentId }),
      badges: [...i.badges],
    })),
  };
}
