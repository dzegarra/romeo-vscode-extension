// Undo of a change group: the PATCHes that put the old values back, each tested against the revision of our
// own write, so a work item someone changed since is not written but reported as a conflict line (FR-014).
import type { ChangeGroup, ChangeLine } from "../../webview/plannerProtocol";
import type { JsonPatchOp } from "./writes";

/** The PATCH of one work item. */
export interface UndoWrite {
  id: number;
  /** The revision our write left; the PATCH starts with a test of it. */
  rev: number;
  ops: JsonPatchOp[];
  /** The lines this write undoes. */
  lines: ChangeLine[];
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
  for (const line of group.lines) byId.set(line.id, [...(byId.get(line.id) ?? []), line]);
  const writes: UndoWrite[] = [];
  for (const [id, lines] of byId) {
    const oldest = new Map<string, string>();
    for (const line of lines) if (!oldest.has(line.field)) oldest.set(line.field, line.old);
    const ops: JsonPatchOp[] = [
      { op: "test", path: "/rev", value: Math.max(...lines.map((l) => l.rev)) },
      ...[...oldest].map(([field, old]): JsonPatchOp =>
        old === ""
          ? { op: "remove", path: `/fields/${field}` }
          : { op: "replace", path: `/fields/${field}`, value: old },
      ),
    ];
    writes.push({ id, rev: Math.max(...lines.map((l) => l.rev)), ops, lines });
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
