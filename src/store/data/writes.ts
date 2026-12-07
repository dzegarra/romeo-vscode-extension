import { createOptimisticAction } from "@tanstack/db";
import type { Gateway } from "../../azdo/gateway";
import type { BatchItem } from "../../azdo/batch";
import { patchWorkItem } from "../../azdo/endpoints/wit";
import { currentFeature, withFeature } from "../../azdo/feature";
import { linksFromRelations } from "../../core/data/links";
import type { Answer } from "../../core/data/merge";
import type { WorkItemRow } from "../../core/data/types";
import { workItemKey } from "./collections";
import type { DataLayer } from "./dataLayer";
import type { Reader } from "./reader";

// The one write path (036/FR-013): apply the change to the row at once, send it with `test /rev`,
// apply the answer's rev; on refusal undo it, notify (item and reason) and read the item again.
// Writes to one item go one after the other, each with the rev of the previous answer.

export interface PatchOp {
  op: string;
  path: string;
  value?: unknown;
}

export interface WriteRequest {
  id: number;
  /** The JSON patch without the `test /rev` op (the writer adds it). */
  ops: readonly PatchOp[];
  /** Changes the row's draft at once (every view updates); omit for a write with nothing to show. */
  optimistic?: (draft: WorkItemRow) => void;
}

/** `item` is the server's answer as it came (with its relations, when it has them). */
export type WriteResult =
  | { ok: true; row: WorkItemRow; item: BatchItem }
  | { ok: false; reason: string };

export interface WriterDeps {
  /** Sends the patch (`test /rev` first) and returns the answered item; throws on 412/refusal. */
  send: (id: number, project: string, ops: readonly PatchOp[]) => Promise<BatchItem>;
  /** Shows a notification (the host's `window.showWarningMessage`). */
  notify: (message: string) => void;
  reader: Pick<Reader, "want">;
  /** After an answered write: T013 shares the row with the other windows. */
  onAnswered?: (row: WorkItemRow) => void;
  now?: () => number;
}

const TITLE = "System.Title";
/** The reason of a 412: the item has a newer revision than the one the write tested. */
export const CONFLICT_REASON = "the item changed meanwhile";

/** `send` for the gateway: 412 and refusals become errors with the server's words. */
export function gatewaySender(gateway: Gateway, org: string): WriterDeps["send"] {
  return async (id, project, ops) => {
    const r = await patchWorkItem(gateway, org, project, id, ops);
    if (r.ok) return r.item;
    throw new Error(r.error.kind === "conflict" ? CONFLICT_REASON : r.error.message);
  };
}

export function createWriter(layer: DataLayer, deps: WriterDeps) {
  const now = deps.now ?? Date.now;
  const rows = layer.collections.workItems;
  const chains = new Map<number, Promise<unknown>>();
  // The rev of each item's last answer: a later optimistic overlay still shows the older rev.
  const lastRev = new Map<number, number>();

  interface Call {
    req: WriteRequest;
    waitFor: Promise<unknown>;
    /** The caller's feature: the send runs after the action's own async hops (006/FR-002). */
    feature: string;
    answered: (row: WorkItemRow, item: BatchItem) => void;
  }

  // Sends the write and applies the answer (the action's mutationFn, or alone when there is no
  // optimistic change: a transaction without a mutation never calls its mutationFn).
  const send = async ({ req, waitFor, feature, answered }: Call): Promise<void> => {
    {
      await waitFor;
      const key = workItemKey(layer.org, req.id);
      const held = rows.get(key);
      if (!held) throw new Error("the item is not held");
      // The row's rev is the previous answer's rev (it was written through sync).
      const item = await withFeature(feature, () =>
        deps.send(req.id, held.project, [
          { op: "test", path: "/rev", value: Math.max(held.rev, lastRev.get(req.id) ?? 0) },
          ...req.ops,
        ]),
      );
      lastRev.set(req.id, item.rev);
      const answer: Answer = {
        id: item.id,
        rev: item.rev,
        fields: item.fields,
        readAt: now(),
        ...(item.relations ? { relations: item.relations } : {}),
        fieldsAsked: Object.keys(item.fields),
      };
      const written = layer.collections.applyAnswers([{ answer, project: held.project }]);
      if (answer.relations && written.includes(item.id)) {
        layer.collections.removeLinksOf([item.id]);
        layer.collections.applyLinks(linksFromRelations(layer.org, item.id, answer.relations));
      }
      answered(held, item);
    }
  };

  const action = createOptimisticAction<Call>({
    onMutate: ({ req }) => {
      const key = workItemKey(layer.org, req.id);
      if (req.optimistic && rows.has(key)) rows.update(key, (d) => req.optimistic!(d));
    },
    mutationFn: send,
  });

  async function write(req: WriteRequest): Promise<WriteResult> {
    const previous = chains.get(req.id) ?? Promise.resolve();
    let row: WorkItemRow | undefined;
    let answer: BatchItem | undefined;
    const call: Call = {
      req,
      waitFor: previous.catch(() => undefined),
      feature: currentFeature(),
      answered: (r, i) => {
        row = r;
        answer = i;
      },
    };
    const settled =
      req.optimistic && rows.has(workItemKey(layer.org, req.id))
        ? action(call).when("settled")
        : send(call);
    const done: Promise<WriteResult> = Promise.resolve(settled).then(
      () => {
        // Settled: the optimistic overlay is gone, the row is the synced answer.
        const answered = rows.get(workItemKey(layer.org, req.id)) ?? row!;
        deps.onAnswered?.(answered);
        return { ok: true as const, row: answered, item: answer! };
      },
      async (e: unknown) => {
        const reason = e instanceof Error ? e.message : String(e);
        const held = rows.get(workItemKey(layer.org, req.id));
        const title = held?.fields[TITLE];
        const name = typeof title === "string" && title ? `#${req.id} ${title}` : `#${req.id}`;
        deps.notify(`Could not save ${name}: ${reason}`);
        await deps.reader
          .want([req.id], Object.keys(held?.fieldsRead ?? { [TITLE]: 0 }), {
            feature: "write",
            force: true,
          })
          .catch(() => undefined);
        return { ok: false as const, reason };
      },
    );
    chains.set(req.id, done);
    void done.finally(() => {
      if (chains.get(req.id) === done) chains.delete(req.id);
    });
    return done;
  }

  return { write };
}

export type Writer = ReturnType<typeof createWriter>;
