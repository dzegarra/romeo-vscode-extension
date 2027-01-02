// The Parent cards (043/FR-006 to FR-008): open children in the release in an area no planner team owns, or in
// another release than their parent. The parent's value is the target. One card per parent and difference. Pure;
// no process, type, state, field or area name (I). What was not read gives no card (II).
import type { WorkItem } from "../../myWork/model";
import { parseRelations } from "../../links/parseRelations";
import type { Classified } from "../../process/model";
import { includesName } from "../../process/names";
import { classify } from "../../process/stateCategory";
import { isOpenCategory, teamOfItem } from "../items";
import { plannerLevelOfType } from "../levels";
import type { PlannerInput } from "../model";
import { pathIsUnder, samePath } from "../../sprints/paths";
import type { TeamSprint } from "../release";
import { pathName } from "../writes";
import { suggestPart, type PartCandidate } from "../releaseFamily";
import { inReleaseShown } from "../releaseTargets";
import type { Found, FinderContext } from "./find";

/** What the Parent kind reads: the plan's work items and the children read for its Features and Epics. */
export type ParentInput = Pick<
  PlannerInput,
  "process" | "levels" | "teams" | "release" | "tree" | "items"
>;

type Option = Found["options"][number];

/** A work item as this kind reads it: lighter than the model's, which leaves out the children of no team. */
interface Kin {
  id: number;
  type: string;
  level: "group" | "card" | "requirement";
  title: string;
  state: string;
  category: Classified;
  iteration: string;
  teamValue: string;
  parentId?: number;
  source: WorkItem;
}

interface Group {
  parent: Kin;
  children: Kin[];
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The same answer for the same input, worked out once: a release repeats its types, areas and iterations. */
function once<T>(work: (key: string) => T): (key: string) => T {
  const known = new Map<string, T>();
  return (key) => {
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = work(key)));
    return value;
  };
}

/** The items on a level of the planner, by id; Removed ones left out. A bug under a card is a requirement of it. */
function readKin(input: ParentInput, field: string): Map<number, Kin> {
  const { process, levels } = input;
  const levelOf = once((type): Kin["level"] | "none" => {
    const level = plannerLevelOfType(levels, type);
    return level ?? (includesName(process.bugTypes, type) ? "requirement" : "none");
  });
  const categoryOf = once((key) => {
    const [type = "", state = ""] = key.split("\u0000");
    return classify(process, type, state);
  });
  const out = new Map<number, Kin>();
  for (const w of input.items) {
    const type = text(w.fields["System.WorkItemType"]);
    const level = levelOf(type);
    if (level === "none") continue;
    const state = text(w.fields["System.State"]);
    const category = categoryOf(`${type}\u0000${state}`);
    if (category === "Removed") continue;
    const raw = w.fields["System.Parent"];
    const parentId = typeof raw === "number" ? raw : parseRelations(w.relations).parent;
    out.set(w.id, {
      id: w.id,
      type,
      level,
      title: text(w.fields["System.Title"]),
      state,
      category,
      iteration: text(w.fields["System.IterationPath"]),
      teamValue: text(w.fields[field]),
      ...(parentId === undefined ? {} : { parentId }),
      source: w,
    });
  }
  return out;
}

const ref = (id: number): string => `#${String(id)}`;
const refs = (items: readonly { id: number }[]): string => items.map((i) => ref(i.id)).join(", ");
const count = (n: number): string => `${String(n)} ${n === 1 ? "item" : "items"}`;
const be = (n: number): string => (n === 1 ? "is" : "are");

function add(groups: Map<number, Group>, parent: Kin, child: Kin): void {
  const group = groups.get(parent.id);
  if (group) group.children.push(child);
  else groups.set(parent.id, { parent, children: [child] });
}

/** What of an item a dismissal depends on. */
const factsOf = (item: Kin): unknown[] => [
  item.id,
  item.teamValue.toLowerCase(),
  item.iteration.toLowerCase(),
  item.category,
];

/** The card fields every kind of difference shares. */
function cardOf(
  difference: "area" | "release" | "feature",
  key: number,
  parent: Kin,
  children: readonly Kin[],
  card: Pick<Found, "title" | "why" | "options" | "secondary">,
  sprints: readonly TeamSprint[],
): Found {
  // By the iteration: a child in an unowned area has no team to place it.
  const starts = children.flatMap((c) =>
    sprints.filter((s) => samePath(s.path, c.iteration)).map((s) => s.start),
  );
  return {
    key: `parent:${difference}:${String(key)}`,
    kind: "parent",
    // The parent last: a child in an unowned area has no card on the board.
    targetIds: [...children.map((c) => c.id), parent.id],
    ...card,
    ...(starts.length > 0 ? { from: Math.min(...starts) } : {}),
    facts: [
      "parent",
      difference,
      factsOf(parent),
      children.map(factsOf),
      card.options.map((o) => o.edit),
    ],
  };
}

export function parentSuggestions(context: FinderContext): Found[] {
  const input = context.family;
  const field = input?.teams[0]?.field;
  if (!input || !field) return [];
  const { release, teams } = input;
  const shown = inReleaseShown(release, context.sprints);
  const inRelease = once((iteration) => shown(iteration));
  const owned = once((value) => !!teamOfItem(teams, { [field]: value }));
  const byId = readKin(input, field);
  // Neither in the release shown nor above it; an unread iteration is neither (FR-007).
  const elsewhere = (item: Kin): boolean =>
    release.kind === "node" &&
    item.iteration !== "" &&
    !inRelease(item.iteration) &&
    !pathIsUnder(release.path, item.iteration, true);

  const areas = new Map<number, Group>();
  const releases = new Map<number, Group>();
  const features: { parent: Kin; child: Kin }[] = [];
  for (const child of byId.values()) {
    const parent = child.parentId === undefined ? undefined : byId.get(child.parentId);
    if (!parent || !isOpenCategory(child.category) || !inRelease(child.iteration)) continue;
    const ofCard = parent.level === "card" && child.level === "requirement";
    const ofGroup = parent.level === "group" && child.level === "card";
    if (!ofCard && !ofGroup) continue;
    if (child.teamValue && !owned(child.teamValue) && owned(parent.teamValue))
      add(areas, parent, child);
    if (!elsewhere(parent)) continue;
    if (ofCard) add(releases, parent, child);
    // The dialog opens only for an item on the board: one in an unowned area gets its area card first.
    else if (context.byId.has(child.id)) features.push({ parent, child });
  }

  const inArea = new Set([...areas.values()].flatMap((g) => g.children.map((c) => c.id)));
  const inOther = new Set([
    ...[...releases.values()].flatMap((g) => g.children.map((c) => c.id)),
    ...features.map((f) => f.child.id),
  ]);
  const total = new Set([...inArea, ...inOther]).size;
  const fixed = (n: number): Option["impact"] => ({ mismatched: [total, total - n] });
  const word = field === "System.AreaPath" ? "area" : "team value";

  const found: Found[] = [];
  for (const { parent, children } of areas.values()) {
    const ids = children.map((c) => c.id);
    const values = [...new Set(children.map((c) => c.teamValue))].join(", ");
    const named = `${parent.type} ${ref(parent.id)}`;
    found.push(
      cardOf(
        "area",
        parent.id,
        parent,
        children,
        {
          title: `${count(children.length)} ${be(children.length)} in another ${word} than ${named} ${parent.title}`,
          why: `${refs(children)}: ${values}, which no planner team owns. The ${word} of ${named} is ${parent.teamValue}.`,
          options: [
            {
              text: `Set the ${word} of ${refs(children)} to ${parent.teamValue}. Their open child items with the same ${word} follow`,
              edit: { type: "teamValue", parentId: parent.id, ids },
              impact: fixed(ids.filter((id) => !inOther.has(id)).length),
            },
          ],
        },
        context.sprints,
      ),
    );
  }

  // The cards of the plan in this release: what a part is picked among, with no request (041/FR-007).
  const candidates: PartCandidate[] = [...byId.values()].flatMap((i) =>
    i.level === "card" && context.byId.get(i.id)?.outside === false && inRelease(i.iteration)
      ? [{ ...i, finished: i.category === "Completed" }]
      : [],
  );
  for (const { parent, children } of releases.values()) {
    const movable = children.filter((c) => c.category === "Proposed");
    const staying = children.filter((c) => c.category !== "Proposed");
    const named = `${parent.type} ${ref(parent.id)}`;
    const target = pathName(parent.iteration);
    const options: Option[] = [];
    if (movable.length > 0) {
      options.push({
        text: `Move ${refs(movable)} to ${target}, where ${named} is: their unstarted child items follow`,
        edit: {
          type: "toParentIteration",
          parentId: parent.id,
          ids: movable.map((c) => c.id),
          staying: staying.map((c) => c.id),
        },
        impact: fixed(movable.length),
      });
    }
    const part = suggestPart(
      { ...parent, related: parseRelations(parent.source.relations).related },
      candidates,
    );
    // Only what a drop on a Feature takes: a card of the plan with a planner team.
    const droppable = children.filter((c) => {
      const item = context.byId.get(c.id);
      return item && !item.outside && item.team !== undefined;
    });
    if (part.kind === "one" && droppable.length > 0) {
      const title = byId.get(part.id)?.title ?? "";
      options.push({
        text: `Put ${refs(droppable)} under ${ref(part.id)} ${title}, the part of ${ref(parent.id)} in this release`,
        edit: { type: "reparent", partId: part.id, ids: droppable.map((c) => c.id) },
        impact: fixed(droppable.filter((c) => !inArea.has(c.id)).length),
      });
    }
    const started = staying.length
      ? ` Started, so they stay: ${staying.map((c) => `${ref(c.id)} (${c.state})`).join(", ")}.`
      : "";
    found.push(
      cardOf(
        "release",
        parent.id,
        parent,
        children,
        {
          title: `${count(children.length)} ${be(children.length)} in this release, ${named} ${parent.title} in ${target}`,
          why: `${refs(children)}: planned in this release. ${named} is in ${parent.iteration}.${started}`,
          options,
        },
        context.sprints,
      ),
    );
  }

  for (const { parent, child } of features) {
    const named = `${parent.type} ${ref(parent.id)}`;
    found.push(
      cardOf(
        "feature",
        child.id,
        parent,
        [child],
        {
          title: `${ref(child.id)} ${child.title} is in this release, ${named} in ${pathName(parent.iteration)}`,
          why: `${ref(child.id)} is in ${child.iteration}. ${named} is in ${parent.iteration}. A ${child.type} changes release with its own dialog.`,
          options: [],
          secondary: { type: "moveRelease", featureId: child.id, target: parent.iteration },
        },
        context.sprints,
      ),
    );
  }
  return found;
}
