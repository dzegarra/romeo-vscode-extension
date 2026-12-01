import type { DependencyRow } from "../../webview/detailsProtocol";
import { menuLevelOf } from "../menu/target";
import { parseRelations } from "../links/parseRelations";
import { classify, stateInfo } from "../process/stateCategory";
import { samePath } from "../sprints/paths";
import type { Sprint } from "../sprints/model";
import type { DetailsInputs, LinkedItem } from "./inputs";

// The Dependencies list (012/FR-013): predecessors and successors in id order with state and
// sprint; a predecessor is at risk when it is still open and its sprint ends after this item's
// sprint starts. Unknown means silent (constitution II): an unreadable linked item, a sprint or
// date that is not known, or a state the process lacks, never gives a mark. Pure.

type Item = NonNullable<DetailsInputs["item"]>;

const sprintOf = (sprints: Sprint[], path: string | undefined): Sprint | undefined =>
  path ? sprints.find((s) => samePath(s.path, path)) : undefined;

export function buildDependencies(
  item: Item,
  inputs: DetailsInputs,
): { predecessors: DependencyRow[]; successors: DependencyRow[] } {
  const linked = new Map(inputs.linked.map((l) => [l.id, l]));
  const links = parseRelations(item.relations);
  const ownPath =
    typeof item.fields["System.IterationPath"] === "string"
      ? (item.fields["System.IterationPath"] as string)
      : undefined;
  const ownStart = sprintOf(inputs.sprints, ownPath)?.start;

  const row = (l: LinkedItem, predecessor: boolean): DependencyRow => {
    const sprint = sprintOf(inputs.sprints, l.iterationPath);
    const category = inputs.process
      ? classify(inputs.process, l.type, l.state, {
          resolvedCountsAsDone: inputs.resolvedCountsAsDone === true,
        })
      : "Unknown";
    const risk =
      predecessor &&
      category !== "Unknown" &&
      category !== "Completed" &&
      category !== "Removed" &&
      ownStart !== undefined &&
      sprint?.finish !== undefined &&
      sprint.finish > ownStart;
    const st = inputs.process ? stateInfo(inputs.process, l.type, l.state) : undefined;
    const color = st?.color ? (st.color.startsWith("#") ? st.color : `#${st.color}`) : undefined;
    return {
      id: l.id,
      typeName: l.type,
      menuLevel: menuLevelOf(inputs.team, l.type),
      title: l.title,
      state: l.state,
      ...(st ? { category: st.category } : {}),
      ...(color ? { stateColor: color } : {}),
      ...(l.assignee
        ? {
            assignee: {
              name: l.assignee.displayName,
              ...(l.assignee.personKey ? { personKey: l.assignee.personKey } : {}),
            },
          }
        : {}),
      ...(sprint ? { sprint: sprint.name } : {}),
      risk,
    };
  };
  const rows = (ids: number[], predecessor: boolean) =>
    [...new Set(ids)]
      .sort((a, b) => a - b)
      .flatMap((id) => {
        const l = linked.get(id);
        return l ? [row(l, predecessor)] : [];
      });
  return {
    predecessors: rows(links.predecessors, true),
    successors: rows(links.successors, false),
  };
}
