// Undo of a change group: the PATCHes that put the old values back, each tested against the revision of our
// own write, so a work item someone changed since is not written but reported as a conflict line (FR-014).
import type { ChangeGroup, ChangeLine, RelationChange } from "../../webview/plannerProtocol";
import { linkEditOps, reverseEdit, type LinkEdit } from "./linkEdits";
import { sameIdentity } from "./assignPlan";
import type { JsonPatchOp } from "./writes";

/** The PATCH of one work item. */
export interface UndoWrite {
  id: number;
  /** The revision our write left; the PATCH starts with a test of it. */
  rev: number;
  ops: JsonPatchOp[];
  /** The lines this write undoes. */
  lines: ChangeLine[];
  /** A parent swap to put back: the host resolves the relation index fresh and adds the operations (`relationOps`). */
  relation?: RelationChange;
  /** A link edit to put back (034): the opposite edit; the host resolves it on a fresh read (`linkUndoOps`). */
  link?: LinkEdit;
  /** An assignee to put back (035): the host checks it on a fresh read (`assignUndoOps`). */
  assign?: { from?: string; to?: string };
}

export type UndoOutcome =
  | { id: number; result: "ok" }
  /** The revision test failed (412): someone changed the item after us. */
  | { id: number; result: "conflict" }
  /** Refused by the server (rule, right): its own message. */
  | { id: number; result: "refused"; message: string };

/**
 * One PATCH per work item, newest write first. Per field the oldest recorded `old` is put back (an empty one
 * removes the field); the revision tested is the latest one we wrote. Nothing to do for an undone group.
 */
export function planUndo(group: ChangeGroup): UndoWrite[] {
  if (group.state === "undone") return [];
  const byId = new Map<number, ChangeLine[]>();
  // Capacity lines (id 0, 045) are put back by the capacity writer, sprint lines (040) by the sprint creator:
  // neither by a work item PATCH. A created copy (041) is left as it is for now.
  for (const line of group.lines.filter((l) => !l.capacity && !l.sprint && !l.created))
    byId.set(line.id, [...(byId.get(line.id) ?? []), line]);
  const writes: UndoWrite[] = [];
  for (const [id, lines] of byId) {
    const oldest = new Map<string, string>();
    // The estimate fields hold numbers: put back as a number, or removed.
    const estimates = new Map<string, number | undefined>();
    let assign: { from?: string; to?: string } | undefined;
    for (const line of lines) {
      if (line.relation || line.link) continue;
      if (line.assign) {
        // The oldest identity comes back; the latest one is what the fresh read must still show.
        assign = {
          ...(assign
            ? assign.from === undefined
              ? {}
              : { from: assign.from }
            : line.assign.from === undefined
              ? {}
              : { from: line.assign.from }),
          ...(line.assign.to === undefined ? {} : { to: line.assign.to }),
        };
        continue;
      }
      if (line.estimate) {
        if (!estimates.has(line.field)) estimates.set(line.field, line.estimate.from);
        continue;
      }
      if (!oldest.has(line.field)) oldest.set(line.field, line.old);
    }
    const swaps = lines.flatMap((l) => (l.relation ? [l.relation] : []));
    const first = swaps[0];
    const last = swaps.at(-1);
    const relation: RelationChange | undefined =
      first && last
        ? {
            rel: first.rel,
            ...(first.oldParent === undefined ? {} : { oldParent: first.oldParent }),
            newParent: last.newParent,
          }
        : undefined;
    const linked = lines.find((l) => l.link);
    const link: LinkEdit | undefined = linked?.link
      ? reverseEdit({
          patched: id,
          ...(linked.link.removed ? { remove: linked.link.removed } : {}),
          ...(linked.link.added ? { add: linked.link.added } : {}),
        })
      : undefined;
    const ops: JsonPatchOp[] = [
      { op: "test", path: "/rev", value: Math.max(...lines.map((l) => l.rev)) },
      ...[...oldest].map(([field, old]): JsonPatchOp =>
        old === ""
          ? { op: "remove", path: `/fields/${field}` }
          : { op: "replace", path: `/fields/${field}`, value: old },
      ),
      ...[...estimates].map(([field, old]): JsonPatchOp =>
        old === undefined
          ? { op: "remove", path: `/fields/${field}` }
          : { op: "add", path: `/fields/${field}`, value: old },
      ),
      ...(assign
        ? [
            assign.from === undefined
              ? ({ op: "remove", path: "/fields/System.AssignedTo" } as JsonPatchOp)
              : ({
                  op: "replace",
                  path: "/fields/System.AssignedTo",
                  value: assign.from,
                } as JsonPatchOp),
          ]
        : []),
    ];
    writes.push({
      id,
      rev: Math.max(...lines.map((l) => l.rev)),
      ops,
      lines,
      ...(relation ? { relation } : {}),
      ...(link ? { link } : {}),
      ...(assign ? { assign } : {}),
    });
  }
  return writes.reverse();
}

/** The line shown when an item was changed after our write. */
export function conflictLine(id: number): string {
  return `#${id} was changed by someone else since; left as it is`;
}

/**
 * The group after an undo ran. Every item restored: undone. Some not: partly, keeping only the lines still
 * applied, with the conflict (or refusal) lines as the error. Nothing restored: unchanged but for the error.
 */
export function afterUndo(group: ChangeGroup, outcomes: readonly UndoOutcome[]): ChangeGroup {
  const ok = new Set(outcomes.filter((o) => o.result === "ok").map((o) => o.id));
  const problems = outcomes.flatMap((o) =>
    o.result === "conflict"
      ? [conflictLine(o.id)]
      : o.result === "refused"
        ? [`#${o.id}: ${o.message}`]
        : [],
  );
  if (problems.length === 0) {
    const { error: _error, ...rest } = group;
    return { ...rest, state: "undone" };
  }
  const left = group.lines.filter((l) => !ok.has(l.id));
  return {
    ...group,
    lines: left,
    state: left.length === group.lines.length ? group.state : "partly",
    error: problems.join("\n"),
  };
}

const parentIdOf = (url: string): number | undefined => {
  const n = Number(/(\d+)\/?$/.exec(url)?.[1]);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

/**
 * The operations that put a parent swap back, from the item as read just now: `remove` the relation to the parent the
 * drop set (its index in the fresh read), `add` the old one (its URL from the removed relation's, same organization),
 * then the field restores. The revision test is the one `planUndo` took from our write's answer. Undefined when the
 * item no longer has the parent we set: someone changed it since (a conflict).
 */
export function relationOps(
  write: UndoWrite,
  relations: readonly { rel: string; url: string }[],
): JsonPatchOp[] | undefined {
  const change = write.relation;
  if (!change) return write.ops;
  const index = relations.findIndex(
    (r) => r.rel === change.rel && parentIdOf(r.url) === change.newParent,
  );
  const current = relations[index];
  if (!current) return undefined;
  const [test, ...fields] = write.ops;
  const back: JsonPatchOp[] =
    change.oldParent === undefined
      ? []
      : [
          {
            op: "add",
            path: "/relations/-",
            value: {
              rel: change.rel,
              url: current.url.replace(/\d+\/?$/, String(change.oldParent)),
            },
          },
        ];
  return [
    test as JsonPatchOp,
    { op: "remove", path: `/relations/${String(index)}` },
    ...back,
    ...fields,
  ];
}

/**
 * The operations that put a link edit back, from the item as read just now: the opposite edit with its relation
 * indexes found fresh, tested against the revision of our own write (never "rev + 1": a link-only write does not
 * raise it, API-WI-26). Undefined when the link we wrote is gone or replaced, or the one we removed is back: someone
 * changed it since (a conflict line, FR-014).
 */
export function linkUndoOps(
  write: UndoWrite,
  relations: readonly { rel: string; url: string }[],
  itemUrl: (id: number) => string,
): JsonPatchOp[] | undefined {
  if (!write.link) return write.ops;
  const result = linkEditOps(write.link, { rev: write.rev, relations }, itemUrl);
  return "ops" in result ? result.ops : undefined;
}

/**
 * The operations that put an assignee back, from the item as read just now: only while it is still at the revision
 * our write left and still assigned to the person we set (or to nobody, when we emptied it). Undefined otherwise:
 * someone changed it since (a conflict line, FR-014).
 */
export function assignUndoOps(
  write: UndoWrite,
  fresh: { rev: number; assignee?: string },
): JsonPatchOp[] | undefined {
  const assign = write.assign;
  if (!assign) return write.ops;
  if (fresh.rev !== write.rev) return undefined;
  if (
    assign.to === undefined
      ? fresh.assignee !== undefined
      : !sameIdentity(fresh.assignee, assign.to)
  )
    return undefined;
  return write.ops;
}
