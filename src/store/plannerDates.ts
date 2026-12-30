import { readWorkItems } from "../azdo/batch";
import type { Gateway } from "../azdo/gateway";
import type { WorkItem } from "../core/myWork/model";
import type { ProcessModel } from "../core/process/model";
import { classify } from "../core/process/stateCategory";
import { samePath, pathIsUnder } from "../core/sprints/paths";
import { dateFieldsOf, datesEnabled } from "../core/planner/dateFields";
import { derivedDates, type DerivedItem } from "../core/planner/derivedDates";
import { syncItems, type SyncItem, type SyncSource } from "../core/planner/sync";
import { plannerLevelOfType } from "../core/planner/levels";
import type { MoveDates } from "../core/planner/move";
import type { TeamSprint } from "../core/planner/release";
import type { ItemLevel } from "../core/planner/items";
import type { ReleaseDates } from "../core/planner/releaseMove";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";

// The reads behind the date lines of a move (033/FR-003, FR-013): the Feature and the Epic the item sits under, read
// fresh with their date fields, then the children the plan does not know (the store's `readMissingChildren`), so the
// derived dates are never computed from a partial picture. No `vscode` import.

export interface PlannerDatesDeps {
  gateway: Gateway;
  /** The store's `readMissingChildren`: each id's children, the plan's and the read ones. */
  readMissing: (ids: readonly number[]) => Promise<Map<number, WorkItem[]>>;
  /** The store's `childrenRead`: every child of the Feature or Epic was read (no request needed). */
  childrenRead: (id: number) => boolean;
}

/** The items of the computation: the plan's model plus the children read, each placed on its sprint. */
function buildItems(
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  range: { start: number; end: number },
  kids: ReadonlyMap<number, WorkItem[]>,
): Map<number, DerivedItem> {
  const model = loaded.model.items;
  const items = new Map<number, DerivedItem>();
  for (const i of model) {
    items.set(i.id, {
      id: i.id,
      type: i.type,
      level: i.level,
      ...(i.parentId === undefined ? {} : { parentId: i.parentId }),
      // The release iteration gives no place in the dates (060/FR-013).
      ...(i.wholeRelease || i.from === undefined || i.to === undefined
        ? {}
        : { from: i.from, to: i.to }),
    });
  }
  const release = loaded.release;
  // A child read for the dates only: its sprint when the release has it; one elsewhere counts as outside the
  // release (the item is then left alone), one on no sprint of the release node is simply not planned.
  const placeOf = (path: string): { from: number; to: number } | undefined => {
    // Before the sprint list: a release-long team's sprint is the release node itself.
    if (release?.kind === "node" && samePath(path, release.path)) return undefined;
    const sprint = sprints.find((s) => !s.projected && samePath(s.path, path));
    if (sprint) return { from: sprint.start, to: sprint.end + 1 };
    if (!path || (release?.kind === "node" && pathIsUnder(path, release.path, true)))
      return undefined;
    return { from: range.start - 2, to: range.start - 1 };
  };
  for (const [parentId, list] of kids) {
    const known = items.get(parentId);
    if (known) items.set(parentId, { ...known, childIds: list.map((w) => w.id) });
    for (const w of list) {
      if (items.has(w.id)) continue;
      const type = text(w.fields["System.WorkItemType"]);
      const level = plannerLevelOfType(loaded.levels, type);
      const place =
        level === "requirement" ? placeOf(text(w.fields["System.IterationPath"])) : undefined;
      const parent = w.fields["System.Parent"];
      items.set(w.id, {
        id: w.id,
        type,
        ...(level ? { level } : {}),
        ...(classify(process, type, text(w.fields["System.State"])) === "Removed"
          ? { removed: true as const }
          : {}),
        parentId: typeof parent === "number" ? parent : parentId,
        ...place,
      });
    }
  }
  return items;
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * The inputs of the date lines of a move, or undefined when there are none: the setting is empty, the item has no
 * Feature, or the plan has no release range. Never throws for a missing piece: the dates are then left out.
 */
export async function readMoveDates(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  itemId: number,
): Promise<MoveDates | undefined> {
  const byId = new Map(loaded.model.items.map((i) => [i.id, i]));
  const parentId = byId.get(itemId)?.parentId;
  return parentId === undefined
    ? undefined
    : readDates(deps, c, loaded, process, sprints, [parentId]);
}

/**
 * The date inputs of a parent drop (033/FR-003, FR-007): the Features the item leaves and joins and their Epics, with
 * the item set under the new parent, so the dates are those after the swap.
 */
export async function readParentDropDates(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  itemId: number,
  oldParent: number | undefined,
  newParent: number,
): Promise<MoveDates | undefined> {
  return readParentDropManyDates(
    deps,
    c,
    loaded,
    process,
    sprints,
    [{ id: itemId, oldParent }],
    newParent,
  );
}

/** The same for several items dropped on one Feature (033/FR-010): every Feature they leave, once, and the one they join. */
export async function readParentDropManyDates(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  moves: readonly { id: number; oldParent: number | undefined }[],
  newParent: number,
): Promise<MoveDates | undefined> {
  const olds = moves.flatMap((m) => m.oldParent ?? []);
  const dates = await readDates(deps, c, loaded, process, sprints, [...olds, newParent]);
  if (!dates) return undefined;
  const items = new Map(dates.items);
  const moved = new Set(moves.map((m) => m.id));
  for (const [id, it] of items) {
    if (it.childIds?.some((k) => moved.has(k))) {
      items.set(id, { ...it, childIds: it.childIds.filter((k) => !moved.has(k)) });
    }
  }
  for (const id of moved) {
    const item = items.get(id);
    if (item) items.set(id, { ...item, parentId: newParent });
  }
  const target = items.get(newParent);
  if (target?.childIds) {
    const add = [...moved].filter((id) => !target.childIds?.includes(id));
    items.set(newParent, { ...target, childIds: [...target.childIds, ...add] });
  }
  return { ...dates, items };
}

/** The date inputs of several cards moved to other sprints (033/FR-010): the Features they sit under, once each. */
export async function readSeveralDates(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  itemIds: readonly number[],
): Promise<MoveDates | undefined> {
  const byId = new Map(loaded.model.items.map((i) => [i.id, i]));
  const parents = itemIds.flatMap((id) => byId.get(id)?.parentId ?? []);
  return parents.length === 0 ? undefined : readDates(deps, c, loaded, process, sprints, parents);
}

async function readDates(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  featureIds: readonly number[],
): Promise<MoveDates | undefined> {
  const setting = loaded.dateFields;
  const range = loaded.model.range;
  if (!datesEnabled(setting) || !range) return undefined;
  const model = loaded.model.items;
  const byId = new Map(model.map((i) => [i.id, i]));
  const features = [...new Set(featureIds)].flatMap((id) => {
    const f = byId.get(id);
    return f && f.level === "card" ? [f] : [];
  });
  if (features.length === 0) return undefined;
  const epics = [
    ...new Map(
      features.flatMap((f) => {
        const p = f.parentId === undefined ? undefined : byId.get(f.parentId);
        return p?.level === "group" ? [[p.id, p] as const] : [];
      }),
    ).values(),
  ];

  const cards = epics.flatMap((epic) =>
    model.filter((i) => i.level === "card" && i.parentId === epic.id).map((i) => i.id),
  );
  const asked = [...new Set([...features.map((f) => f.id), ...epics.map((e) => e.id), ...cards])];
  const kids = await deps.readMissing(asked);
  // The Epic's cards the plan does not hold are read as its children: their own children are needed too.
  const more = epics
    .flatMap((epic) => kids.get(epic.id) ?? [])
    .filter(
      (w) => plannerLevelOfType(loaded.levels, text(w.fields["System.WorkItemType"])) === "card",
    )
    .map((w) => w.id)
    .filter((id) => !asked.includes(id));
  if (more.length > 0) for (const [id, list] of await deps.readMissing(more)) kids.set(id, list);

  const fieldNames = [setting.start, setting.target].filter((n): n is string => !!n);
  const wanted = [...features, ...epics];
  const fresh = await readWorkItems(
    deps.gateway,
    c.org,
    wanted.map((p) => p.id),
    { fields: ["System.Title", "System.WorkItemType", ...fieldNames] },
  );
  const freshOf = new Map(fresh.map((w) => [w.id, w]));
  if (wanted.some((p) => !freshOf.has(p.id))) return undefined;

  const items = buildItems(loaded, process, sprints, range, kids);
  const parents = wanted.map((p) => {
    const w = freshOf.get(p.id) as NonNullable<ReturnType<typeof freshOf.get>>;
    const known = items.get(p.id);
    items.set(p.id, {
      ...(known as DerivedItem),
      ...(setting.start ? { start: w.fields[setting.start] } : {}),
      ...(setting.target ? { target: w.fields[setting.target] } : {}),
    });
    return { id: p.id, rev: w.rev ?? p.rev, type: p.type, title: text(w.fields["System.Title"]) };
  });
  return { setting, typeFields: loaded.typeFieldTypes, range, items, parents };
}

/**
 * The Features and Epics whose dates differ from the derived ones, computed from the loaded plan with NO request
 * (033/FR-012): the stored dates come with the load, and an item whose children were not all read is left alone.
 */
export async function planSyncItems(
  deps: PlannerDatesDeps,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
): Promise<SyncItem[]> {
  const setting = loaded.dateFields;
  const range = loaded.model.range;
  if (!datesEnabled(setting) || !range) return [];
  const model = loaded.model.items;
  const cardIds = new Set(model.filter((i) => i.level === "card").map((i) => i.id));
  const sources = loaded.dateSources;
  const wanted = sources.filter((s) => deps.childrenRead(s.id)).map((s) => s.id);
  if (wanted.length === 0) return [];
  const kids = await deps.readMissing(wanted); // all read already: no request
  // A group is complete only when every card under it is too.
  const cardsOf = (id: number): number[] => [
    ...new Set([
      ...model.filter((i) => i.level === "card" && i.parentId === id).map((i) => i.id),
      ...(kids.get(id) ?? [])
        .filter(
          (k) =>
            plannerLevelOfType(loaded.levels, text(k.fields["System.WorkItemType"])) === "card",
        )
        .map((k) => k.id),
    ]),
  ];
  const complete = new Set(
    wanted.filter((id) => cardIds.has(id) || cardsOf(id).every((c) => deps.childrenRead(c))),
  );
  for (const id of complete)
    for (const k of kids.get(id) ?? [])
      if (!kids.has(k.id) && deps.childrenRead(k.id)) {
        for (const [cid, list] of await deps.readMissing([k.id])) kids.set(cid, list);
      }
  const items = buildItems(loaded, process, sprints, range, kids);
  const ctx = { items, range, setting, typeFields: loaded.typeFieldTypes };
  const done = sources.filter((s) => complete.has(s.id));
  for (const s of done) {
    const known = items.get(s.id);
    if (known) items.set(s.id, { ...known, start: s.start, target: s.target });
  }
  return syncItems(
    done,
    done.map((x) => derivedDates(x.id, ctx)),
    setting,
  );
}

/**
 * The listed Features and Epics again from a fresh read (033/FR-004, FR-013): their date fields and revision, and
 * their children's sprints, in batches of 200. What `confirmSync` compares with the list the person confirmed.
 */
export async function readSyncItems(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  sprints: readonly TeamSprint[],
  listed: readonly number[],
): Promise<SyncItem[]> {
  const setting = loaded.dateFields;
  const range = loaded.model.range;
  if (!datesEnabled(setting) || !range || listed.length === 0) return [];
  const level = new Map(loaded.model.items.map((i) => [i.id, i.level]));
  const ids = listed.filter((id) => level.has(id));
  const kids = await deps.readMissing(ids);
  // The cards under a listed Epic carry their own children.
  const cardKids = ids
    .filter((id) => level.get(id) === "group")
    .flatMap((id) => kids.get(id) ?? [])
    .filter(
      (w) => plannerLevelOfType(loaded.levels, text(w.fields["System.WorkItemType"])) === "card",
    )
    .map((w) => w.id)
    .filter((id) => !kids.has(id));
  if (cardKids.length > 0)
    for (const [id, list] of await deps.readMissing(cardKids)) kids.set(id, list);
  const kidIds = [...new Set([...kids.values()].flatMap((l) => l.map((w) => w.id)))];
  const fieldNames = [setting.start, setting.target].filter((n): n is string => !!n);
  const fresh = await readWorkItems(deps.gateway, c.org, [...ids, ...kidIds], {
    fields: [
      "System.Title",
      "System.WorkItemType",
      "System.State",
      "System.IterationPath",
      "System.Parent",
      ...fieldNames,
    ],
  });
  const freshOf = new Map(fresh.map((w) => [w.id, w]));
  const freshKids = new Map(
    [...kids].map(([id, list]) => [id, list.map((w) => freshOf.get(w.id) ?? w)] as const),
  );
  const items = buildItems(loaded, process, sprints, range, freshKids);
  const sources: SyncSource[] = [];
  for (const id of ids) {
    const w = freshOf.get(id);
    const known = items.get(id);
    if (!w || !known) continue;
    const start = setting.start ? w.fields[setting.start] : undefined;
    const target = setting.target ? w.fields[setting.target] : undefined;
    items.set(id, { ...known, start, target });
    sources.push({
      id,
      rev: w.rev,
      title: text(w.fields["System.Title"]),
      type: text(w.fields["System.WorkItemType"]) || known.type,
      start,
      target,
    });
  }
  const ctx = { items, range, setting, typeFields: loaded.typeFieldTypes };
  return syncItems(
    sources,
    sources.map((x) => derivedDates(x.id, ctx)),
    setting,
  );
}

/**
 * The date inputs of a release move (041/FR-013): the family's Features and Epics read fresh with their date fields,
 * and all their children. The plan takes the moved items out of their parents (releaseMove.ts). Undefined unless
 * both date fields are set.
 */
export async function readReleaseDates(
  deps: PlannerDatesDeps,
  c: Connection,
  loaded: LoadedPlan,
  process: ProcessModel,
  family: readonly { id: number; type: string; level: string }[],
): Promise<ReleaseDates | undefined> {
  const setting = loaded.dateFields;
  const range = loaded.model.range;
  const fields = [...loaded.typeFieldTypes.keys()].flatMap((type) => {
    const names = dateFieldsOf(loaded.typeFieldTypes, type, setting);
    return names ? [{ type, ...names }] : [];
  });
  const names = fields[0];
  if (!names || !range) return undefined;
  // Groups first: a card the plan does not hold is added as its group's child before its own children.
  const wanted = [
    ...family.filter((i) => i.level === "group"),
    ...family.filter((i) => i.level === "card"),
  ];
  if (wanted.length === 0) return undefined;
  const ids = wanted.map((i) => i.id);
  const kids = await deps.readMissing(ids);
  // A group's cards outside the family (a Feature moved on its own has siblings) need their children too.
  const siblings = wanted
    .filter((i) => i.level === "group")
    .flatMap((g) => kids.get(g.id) ?? [])
    .filter(
      (w) => plannerLevelOfType(loaded.levels, text(w.fields["System.WorkItemType"])) === "card",
    )
    .map((w) => w.id)
    .filter((id) => !kids.has(id));
  if (siblings.length > 0)
    for (const [id, list] of await deps.readMissing(siblings)) kids.set(id, list);
  const fresh = await readWorkItems(deps.gateway, c.org, ids, {
    fields: ["System.WorkItemType", names.start, names.target],
  });
  const freshOf = new Map(fresh.map((w) => [w.id, w]));
  if (ids.some((id) => !freshOf.has(id))) return undefined;

  const items = buildItems(loaded, process, loaded.sprints, range, kids);
  for (const { id, type, level } of wanted) {
    const w = freshOf.get(id) as NonNullable<ReturnType<typeof freshOf.get>>;
    const children = kids.get(id)?.map((k) => k.id);
    items.set(id, {
      ...(items.get(id) ?? { id, type, level: level as ItemLevel }),
      ...(children ? { childIds: children } : {}),
      start: w.fields[names.start],
      target: w.fields[names.target],
    });
  }
  return {
    start: names.start,
    target: names.target,
    types: fields.map((f) => f.type),
    range,
    teams: loaded.owners,
    sprints: loaded.sprints,
    items: [...items.values()],
  };
}
