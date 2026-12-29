// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
// Link editing of the release planner (034): the kinds a pair of cards can get, what is off and why, the menu
// entries and pick lists of a link, and the JSON Patch of an edit after a fresh read. Dependencies are late by the
// days of the sprints (032, across cadences), never by columns. Pure: the host reads, patches and undoes
// (constitution III). No process name here: only the link reference names, shared by every process.
import { dependencyBadge } from "./risks";
import type { PlannerItem } from "./items";
import { withRevTest, type JsonPatchOp } from "./writes";

export type LinkKind =
  | { kind: "dependency"; first: number; then: number }
  | { kind: "related"; a: number; b: number }
  | { kind: "duplicate"; duplicate: number; of: number };

/** One kind of the link card: red when `late`, off with its reason. */
export interface KindOffer {
  link: LinkKind;
  late?: boolean;
  off?: "already" | "cycle";
}

/** One PATCH on `patched`: the old relation out, the new one in (either may be missing). */
export interface LinkEdit {
  patched: number;
  remove?: LinkKind;
  add?: LinkKind;
}

/** A link under the pointer: the arrow or dotted line; `drawn` is `[from, to]` as drawn (a dependency: predecessor first). */
export interface LinkMenuTarget {
  line: "dependency" | "related";
  a: number;
  b: number;
  drawn: [number, number];
}

/** What link editing reads of an item. */
export type LinkItem = Pick<
  PlannerItem,
  "id" | "level" | "open" | "predecessorIds" | "successorIds" | "from" | "to"
> &
  Partial<Pick<PlannerItem, "relatedIds" | "duplicateIds" | "title" | "wholeRelease">>;

export type LinkCheck = { ok: true } | { ok: false; reason: string };

const REL_PREDECESSOR = "System.LinkTypes.Dependency-Reverse";
const REL_SUCCESSOR = "System.LinkTypes.Dependency-Forward";
const REL_RELATED = "System.LinkTypes.Related";
const REL_DUPLICATE_OF = "System.LinkTypes.Duplicate-Reverse";
const REL_DUPLICATES = "System.LinkTypes.Duplicate-Forward";

const byId = (items: readonly LinkItem[]): Map<number, LinkItem> =>
  new Map(items.map((item) => [item.id, item]));

const isCard = (item: LinkItem | undefined): item is LinkItem =>
  item?.level === "requirement" || item?.level === "bug";

/** Whether a link of any kind can join the two: two different cards of the requirement level (PBIs or Bugs) of the plan. */
export function checkLinkEnds(items: readonly LinkItem[], x: number, y: number): LinkCheck {
  if (!Number.isInteger(x) || !Number.isInteger(y))
    return { ok: false, reason: "Not a card of the plan." };
  if (x === y) return { ok: false, reason: "A work item cannot be linked to itself." };
  const map = byId(items);
  return isCard(map.get(x)) && isCard(map.get(y))
    ? { ok: true }
    : { ok: false, reason: "A link joins two cards of the plan." };
}

/** The successors of an id, from either end that holds the link. */
function successorsOf(items: readonly LinkItem[]): Map<number, number[]> {
  const next = new Map<number, number[]>();
  const add = (from: number, to: number): void => {
    next.set(from, [...(next.get(from) ?? []), to]);
  };
  for (const item of items) {
    for (const id of item.predecessorIds) add(id, item.id);
    for (const id of item.successorIds) add(item.id, id);
  }
  return next;
}

/** Whether `first` before `then` closes a cycle on the loaded dependency links: `then` already comes before `first`. */
export function closesCycle(items: readonly LinkItem[], first: number, then: number): boolean {
  const next = successorsOf(items);
  const seen = new Set<number>();
  const stack = [then];
  while (stack.length) {
    const current = stack.pop() as number;
    if (current === first) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(next.get(current) ?? []));
  }
  return false;
}

const hasDependency = (map: Map<number, LinkItem>, first: number, then: number): boolean =>
  (map.get(then)?.predecessorIds.includes(first) ?? false) ||
  (map.get(first)?.successorIds.includes(then) ?? false);

const hasRelated = (map: Map<number, LinkItem>, x: number, y: number): boolean =>
  (map.get(x)?.relatedIds?.includes(y) ?? false) || (map.get(y)?.relatedIds?.includes(x) ?? false);

/** A duplicate link joins the pair, in either direction (the other direction is a conversion, not a new link). */
const hasDuplicate = (map: Map<number, LinkItem>, x: number, y: number): boolean =>
  (map.get(x)?.duplicateIds?.includes(y) ?? false) ||
  (map.get(y)?.duplicateIds?.includes(x) ?? false);

/**
 * Late by the days of the sprints (032): the first item's sprint ends after the second's starts and they do not
 * overlap. Only an open first item; no days, no judgement.
 */
export function isLate(first: LinkItem | undefined, then: LinkItem | undefined): boolean {
  return (
    first !== undefined &&
    then !== undefined &&
    first.open &&
    dependencyBadge(first, then) === "late"
  );
}

/**
 * The five kinds of the link card for a drop of `from` on `to`: the two dependency directions (red when `late`, off
 * for `already` there or `cycle`), Related (off when already there), and the two duplicate directions. Order: the
 * dependency "from first" , "to first", Related, "from is a duplicate", "to is a duplicate".
 */
export function linkOffers(items: readonly LinkItem[], from: number, to: number): KindOffer[] {
  const map = byId(items);
  const dependency = (first: number, then: number): KindOffer => {
    const link: LinkKind = { kind: "dependency", first, then };
    const late = isLate(map.get(first), map.get(then));
    if (hasDependency(map, first, then)) return { link, off: "already" };
    if (closesCycle(items, first, then)) return { link, off: "cycle" };
    return late ? { link, late } : { link };
  };
  const duplicate = (dup: number, of: number): KindOffer => {
    const link: LinkKind = { kind: "duplicate", duplicate: dup, of };
    return hasDuplicate(map, dup, of) ? { link, off: "already" } : { link };
  };
  const [a, b] = from < to ? [from, to] : [to, from];
  const related: KindOffer = { link: { kind: "related", a, b } };
  return [
    dependency(from, to),
    dependency(to, from),
    hasRelated(map, from, to) ? { ...related, off: "already" } : related,
    duplicate(from, to),
    duplicate(to, from),
  ];
}

/**
 * Refuses what the host must check again before writing (FR-003): itself, an item outside the plan, a link that is
 * there already, a cycle. Longer cycles the planner cannot see are refused by Azure DevOps (API-WI-23).
 */
export function checkNewLink(items: readonly LinkItem[], link: LinkKind): LinkCheck {
  const [x, y] = endsOf(link);
  const ends = checkLinkEnds(items, x, y);
  if (!ends.ok) return ends;
  const offer = linkOffers(items, x, y).find((o) => sameLink(o.link, link));
  if (offer?.off === "already") return { ok: false, reason: "That link is already there." };
  if (offer?.off === "cycle")
    return { ok: false, reason: "The link would close a cycle of dependencies." };
  return { ok: true };
}

/** The two ends of a link: `[x, y]` as written in the kind. */
export function endsOf(link: LinkKind): [number, number] {
  if (link.kind === "dependency") return [link.first, link.then];
  if (link.kind === "related") return [link.a, link.b];
  return [link.duplicate, link.of];
}

/** The same link: a Related one in either order, the others as written. */
export function sameLink(x: LinkKind, y: LinkKind): boolean {
  if (x.kind !== y.kind) return false;
  const [x1, x2] = endsOf(x);
  const [y1, y2] = endsOf(y);
  return x.kind === "related"
    ? Math.min(x1, x2) === Math.min(y1, y2) && Math.max(x1, x2) === Math.max(y1, y2)
    : x1 === y1 && x2 === y2;
}

// ---- direction and menu entries ----

/**
 * The two items of a pair in the order the pick list offers first: the one whose sprint starts earlier (by start
 * day, across cadences) comes first. The same start, or a missing one: the order they come in (FR-005).
 */
export function orderedPair(items: readonly LinkItem[], a: number, b: number): [number, number] {
  const map = byId(items);
  const fa = map.get(a)?.from;
  const fb = map.get(b)?.from;
  return fa !== undefined && fb !== undefined && fb < fa ? [b, a] : [a, b];
}

/** The keys of `data-vscode-context` of a link element, plus whether editing is on (the `when` of the menu entries). */
export function linkMenuContext(
  target: LinkMenuTarget,
  planEditing: boolean,
): Record<string, unknown> {
  return {
    plannerLink: target.line,
    linkA: target.a,
    linkB: target.b,
    linkFrom: target.drawn[0],
    linkTo: target.drawn[1],
    planEditing,
  };
}

/** What a link entry of the menu receives back; undefined when it was not run from a link. */
export function parseLinkMenuTarget(argument: unknown): LinkMenuTarget | undefined {
  if (typeof argument !== "object" || argument === null) return undefined;
  const { plannerLink, linkA, linkB, linkFrom, linkTo } = argument as Record<string, unknown>;
  if (
    (plannerLink !== "dependency" && plannerLink !== "related") ||
    typeof linkA !== "number" ||
    typeof linkB !== "number" ||
    typeof linkFrom !== "number" ||
    typeof linkTo !== "number" ||
    !linkA ||
    !linkB ||
    !linkFrom ||
    !linkTo
  )
    return undefined;
  return { line: plannerLink, a: linkA, b: linkB, drawn: [linkFrom, linkTo] };
}

/** The kinds a link can be made into from the menu. */
export type MenuTargetKind = "dependency" | "related" | "duplicate";

/** The entries a link offers: Related and dependency lines can each become the other two. */
export function menuEntries(target: LinkMenuTarget): MenuTargetKind[] {
  return target.line === "related" ? ["dependency", "duplicate"] : ["related", "duplicate"];
}

/** One item of the pick list: what it says, and what the edit writes. */
export interface LinkChoice {
  label: string;
  detail: string;
  link: LinkKind;
}

const titleOf = (map: Map<number, LinkItem>, id: number): string => {
  const title = map.get(id)?.title;
  return title ? `#${String(id)} ${title}` : `#${String(id)}`;
};

/**
 * The two choices of "Make it a dependency…" (a Related line) or "Make it a duplicate link…" (either line). A
 * Related line says nothing about order: the item whose sprint starts earlier comes first (FR-005); a dependency
 * keeps its drawn order first.
 */
export function linkChoices(
  items: readonly LinkItem[],
  target: LinkMenuTarget,
  kind: "dependency" | "duplicate",
): LinkChoice[] {
  const map = byId(items);
  const [x, y] = target.line === "related" ? orderedPair(items, target.a, target.b) : target.drawn;
  const sign = kind === "dependency" ? "→" : "≡";
  const choice = (first: number, second: number): LinkChoice => ({
    label:
      kind === "dependency"
        ? `#${String(first)} first, then #${String(second)}`
        : `#${String(first)} is a duplicate of #${String(second)}`,
    detail: `${titleOf(map, first)}  ${sign}  ${titleOf(map, second)}`,
    link:
      kind === "dependency"
        ? { kind: "dependency", first, then: second }
        : { kind: "duplicate", duplicate: first, of: second },
  });
  return [choice(x, y), choice(y, x)];
}

// ---- edits ----

/** The LinkEdit of a menu entry: the drawn link becomes `to`; the item that receives the new relation is patched. */
export function convertEdit(from: LinkKind, to: LinkKind): LinkEdit {
  return { patched: receiver(to), remove: from, add: to };
}

/** A new link: one relation added on the item that receives it. */
export const addEdit = (link: LinkKind): LinkEdit => ({ patched: receiver(link), add: link });

/** A link deleted from the item that holds it (`holder` is one of its two ends: the drawn end). */
export const removeEdit = (link: LinkKind, holder: number): LinkEdit => ({
  patched: holder,
  remove: link,
});

/** The item that receives a link: the second of a dependency or a Related one, the duplicate. */
export function receiver(link: LinkKind): number {
  if (link.kind === "dependency") return link.then;
  if (link.kind === "related") return link.b;
  return link.duplicate;
}

/** The opposite edit, to undo: what was added is removed, what was removed is added back, on the same item. */
export function reverseEdit(edit: LinkEdit): LinkEdit {
  return {
    patched: edit.patched,
    ...(edit.add ? { remove: edit.add } : {}),
    ...(edit.remove ? { add: edit.remove } : {}),
  };
}

/** The relation `patched` holds for a link: its reference name and the id at the other end. */
export function relationOf(
  link: LinkKind,
  patched: number,
): { rel: string; id: number } | undefined {
  switch (link.kind) {
    case "dependency":
      if (patched === link.then) return { rel: REL_PREDECESSOR, id: link.first };
      return patched === link.first ? { rel: REL_SUCCESSOR, id: link.then } : undefined;
    case "related":
      if (patched === link.b) return { rel: REL_RELATED, id: link.a };
      return patched === link.a ? { rel: REL_RELATED, id: link.b } : undefined;
    case "duplicate":
      if (patched === link.duplicate) return { rel: REL_DUPLICATE_OF, id: link.of };
      return patched === link.of ? { rel: REL_DUPLICATES, id: link.duplicate } : undefined;
  }
}

/** A work item as read just now: its revision and relations. */
export interface FreshRelations {
  rev: number;
  relations: readonly { rel: string; url: string }[];
}

const TARGET = /\/workItems\/(\d+)\/?$/i;
const targetOf = (url: string): number | undefined => {
  const m = TARGET.exec(url);
  return m ? Number(m[1]) : undefined;
};

/**
 * The JSON Patch of an edit on the item as read just now: `test /rev`, `remove /relations/{i}` by the fresh index
 * (when converting or deleting), `add /relations/-` (FR-006). `error` when the link to remove is gone, the one to
 * add is there already, or the url of a new relation cannot be built: nothing is written then.
 */
export function linkEditOps(
  edit: LinkEdit,
  fresh: FreshRelations,
  itemUrl: (id: number) => string,
): { ops: JsonPatchOp[] } | { error: string } {
  const ops: JsonPatchOp[] = [];
  const mine = (link: LinkKind): { rel: string; id: number } | undefined =>
    relationOf(link, edit.patched);
  const find = (rel: string, id: number): number =>
    fresh.relations.findIndex((r) => r.rel === rel && targetOf(r.url) === id);
  if (edit.remove) {
    const old = mine(edit.remove);
    const index = old ? find(old.rel, old.id) : -1;
    if (!old || index < 0)
      return {
        error: `#${String(edit.patched)} has no such link any more: refresh the plan.`,
      };
    ops.push({ op: "remove", path: `/relations/${String(index)}` });
  }
  if (edit.add) {
    const next = mine(edit.add);
    if (!next) return { error: `#${String(edit.patched)} is not an end of that link.` };
    const removedSame =
      edit.remove && mine(edit.remove)?.rel === next.rel && mine(edit.remove)?.id === next.id;
    if (find(next.rel, next.id) >= 0 && !removedSame)
      return { error: `#${String(edit.patched)} already has that link to #${String(next.id)}.` };
    ops.push({
      op: "add",
      path: "/relations/-",
      value: { rel: next.rel, url: itemUrl(next.id) },
    });
  }
  return { ops: withRevTest(fresh.rev, ops) };
}

/** A link in ids, for the Changes lines and the group title. */
export function describeLink(link: LinkKind): string {
  const [x, y] = endsOf(link);
  if (link.kind === "dependency") return `#${String(x)} → #${String(y)}`;
  if (link.kind === "related") return `#${String(x)} ↔ #${String(y)}`;
  return `#${String(x)} is a duplicate of #${String(y)}`;
}

/** The title of a group in Changes: what the edit does, in ids. */
export function describeEdit(edit: LinkEdit): string {
  if (edit.remove && edit.add)
    return `Changed ${describeLink(edit.remove)} to ${describeLink(edit.add)}`;
  if (edit.add) return `Linked ${describeLink(edit.add)}`;
  return `Removed ${edit.remove ? describeLink(edit.remove) : "a link"}`;
}

/** The two ends of an edit that the model holds (the removed link's and the added one's), each once. */
export function editEnds(edit: LinkEdit): number[] {
  return [
    ...new Set([
      ...(edit.remove ? endsOf(edit.remove) : []),
      ...(edit.add ? endsOf(edit.add) : []),
    ]),
  ];
}

/**
 * The relations of item `id` after the edit went through: the removed link's relation out (the first match), the
 * added one's in. The other items keep theirs. Both ends of a link list it (API-WI-22), so the model patches both.
 */
export function relationsAfter<R extends { rel: string; url: string }>(
  relations: readonly R[],
  id: number,
  edit: LinkEdit,
  itemUrl: (id: number) => string,
): (R | { rel: string; url: string })[] {
  let out: (R | { rel: string; url: string })[] = [...relations];
  const gone = edit.remove ? relationOf(edit.remove, id) : undefined;
  if (gone) {
    const index = out.findIndex((r) => r.rel === gone.rel && targetOf(r.url) === gone.id);
    if (index >= 0) out = out.filter((_, i) => i !== index);
  }
  const next = edit.add ? relationOf(edit.add, id) : undefined;
  if (next) out.push({ rel: next.rel, url: itemUrl(next.id) });
  return out;
}
