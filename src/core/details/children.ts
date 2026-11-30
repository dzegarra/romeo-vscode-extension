import type { ChildRowModel, ChildrenModel, TypeMarker } from "../../webview/detailsProtocol";
import { menuLevelOf } from "../menu/target";
import { parseArtifactLink } from "../links/devLinks";
import { parseRelations } from "../links/parseRelations";
import { includesName } from "../process/names";
import { typeInfo } from "../process/processModel";
import { stateInfo } from "../process/stateCategory";
import { valueOf } from "../sidebar/inputs";
import type { PullRequestFact } from "../sidebar/inputs";
import type { DetailsInputs } from "./inputs";
import { stateOptions } from "./stateBar";

// The Children list (012/FR-005, FR-014): rows from the child links in id order. A child that was
// not read is left out silently (constitution II). Tasks mode: the item is at the requirement level
// or is a bug and the team's task level is known; its tasks (children of a task-level type) replace
// the list, each with a state button, and a task can be added. Pure.

type Item = NonNullable<DetailsInputs["item"]>;

const hex = (c: string | undefined) => (c ? (c.startsWith("#") ? c : `#${c}`) : undefined);

function marker(inputs: DetailsInputs, type: string): TypeMarker {
  const ti = inputs.process ? typeInfo(inputs.process, type) : undefined;
  const color = hex(ti?.color);
  return { name: type, ...(color ? { color } : {}), ...(ti?.icon ? { icon: ti.icon } : {}) };
}

// A task's branches and pull requests from its relations (013 R6, FR-009): "repo: branch" when a PR
// fact names the repository, else the branch; a PR title only when the PR facts hold the PR.
function taskLinks(
  relations: NonNullable<Item["relations"]>,
  inputs: DetailsInputs,
): Pick<ChildRowModel, "branches" | "pullRequests"> {
  const prs = inputs.prFacts;
  const facts: PullRequestFact[] = [
    ...(prs ? (valueOf(prs.mine) ?? []) : []),
    ...Object.values(prs ? (valueOf(prs.linked) ?? {}) : {}),
  ];
  const branches: string[] = [];
  const pullRequests: { id: number; title?: string }[] = [];
  for (const r of relations) {
    if (r.rel !== "ArtifactLink") continue;
    const link = parseArtifactLink(r.url);
    if (link.kind === "branch") {
      const repo = facts.find(
        (p) => p.repoId.toLowerCase() === link.repositoryId.toLowerCase(),
      )?.repoName;
      const label = repo ? `${repo}: ${link.branch}` : link.branch;
      if (!branches.includes(label)) branches.push(label);
    } else if (link.kind === "pullRequest") {
      if (pullRequests.some((p) => p.id === link.pullRequestId)) continue;
      const title = facts.find(
        (p) =>
          p.id === link.pullRequestId && p.repoId.toLowerCase() === link.repositoryId.toLowerCase(),
      )?.title;
      pullRequests.push({ id: link.pullRequestId, ...(title ? { title } : {}) });
    }
  }
  return {
    ...(branches.length > 0 ? { branches } : {}),
    ...(pullRequests.length > 0 ? { pullRequests } : {}),
  };
}

export function buildChildren(item: Item, inputs: DetailsInputs): ChildrenModel {
  const levels = inputs.team?.levels ?? [];
  const taskTypes = levels.find((l) => l.kind === "task")?.types ?? [];
  const atRequirement = levels.some(
    (l) => l.kind === "requirement" && includesName(l.types, item.type),
  );
  const isBug = includesName(inputs.process?.bugTypes ?? [], item.type);
  const tasksMode = taskTypes.length > 0 && (atRequirement || isBug);
  const linked = new Map(inputs.linked.map((l) => [l.id, l]));
  const ids = [...new Set(parseRelations(item.relations).children)].sort((a, b) => a - b);
  const rows: ChildRowModel[] = [];
  for (const id of ids) {
    const c = linked.get(id);
    if (!c) continue;
    if (tasksMode && !includesName(taskTypes, c.type)) continue;
    const st = inputs.process ? stateInfo(inputs.process, c.type, c.state) : undefined;
    const ti = inputs.process ? typeInfo(inputs.process, c.type) : undefined;
    const color = hex(st?.color);
    const typeColor = hex(ti?.color);
    const row: ChildRowModel = {
      id,
      type: c.type,
      menuLevel: menuLevelOf(inputs.team, c.type),
      title: c.title,
      state: c.state,
      ...(color ? { stateColor: color } : {}),
      ...(st ? { category: st.category } : {}),
      ...(typeColor ? { typeColor } : {}),
      ...(ti?.icon ? { typeIcon: ti.icon } : {}),
      ...(c.assignee?.displayName
        ? {
            assignee: c.assignee.displayName,
            ...(c.assignee.personKey ? { personKey: c.assignee.personKey } : {}),
          }
        : {}),
    };
    if (tasksMode) {
      if (c.rev !== undefined) row.rev = c.rev;
      if (c.relations) Object.assign(row, taskLinks(c.relations, inputs));
      row.states = stateOptions({ id, type: c.type, state: c.state }, inputs);
      const writing = inputs.taskPending?.[id];
      if (writing !== undefined) {
        row.writing = writing;
        row.state = writing; // the shown state is the pending one while writing
        const w = inputs.process ? stateInfo(inputs.process, c.type, writing) : undefined;
        const wc = hex(w?.color);
        if (wc) row.stateColor = wc;
        else delete row.stateColor;
        if (w) row.category = w.category;
        else delete row.category;
      }
      const refused = inputs.taskRefused?.[id];
      if (refused !== undefined) row.refused = refused;
    }
    rows.push(row);
  }
  if (!tasksMode) return { mode: "children", rows, canAddTask: false, taskTypes: [] };
  const model: ChildrenModel = {
    mode: "tasks",
    rows,
    canAddTask: true,
    taskTypes: taskTypes.length > 1 ? [...taskTypes] : [],
    taskType: marker(inputs, taskTypes[0]!),
  };
  if (inputs.pending?.kind === "addTask") model.adding = inputs.pending.title;
  if (inputs.addRefused) model.addRefused = inputs.addRefused;
  return model;
}
