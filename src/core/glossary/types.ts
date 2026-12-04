import type { ProcessModel, TeamBacklogModel } from "../process/model";
import { includesName } from "../process/names";
import { levelOfType } from "../process/teamBacklog";
import type { GlossaryType } from "./model";

// Types of the glossary (030/FR-006): the process model's types with their states in process
// order and the backlog level of the first chosen team. Hidden or disabled types go last.

export function glossaryTypes(process: ProcessModel, firstTeam?: TeamBacklogModel): GlossaryType[] {
  const rows = process.types.map((t): GlossaryType => {
    const level = firstTeam ? levelOfType(firstTeam, t.name) : undefined;
    return {
      name: t.name,
      ...(t.referenceName ? { referenceName: t.referenceName } : {}),
      ...(t.color ? { color: t.color } : {}),
      ...(t.icon ? { icon: t.icon } : {}),
      ...(level ? { level: level.name } : {}),
      hidden: includesName(process.hiddenTypes, t.name),
      disabled: t.disabled,
      states: t.states.map((s) => ({
        name: s.name,
        category: s.category,
        ...(s.color ? { color: s.color } : {}),
      })),
    };
  });
  const last = (t: GlossaryType) => (t.hidden || t.disabled ? 1 : 0);
  return rows
    .map((t, i) => ({ t, i }))
    .sort((a, b) => last(a.t) - last(b.t) || a.i - b.i)
    .map((x) => x.t);
}
