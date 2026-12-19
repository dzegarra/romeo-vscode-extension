import type { Gateway } from "../../azdo/gateway";
import { BATCH_SIZE, readWorkItems, type BatchItem, type BatchShape } from "../../azdo/batch";
import type { RequestLog } from "../../azdo/requestLog";
import { gaps, type Read } from "../../core/data/gaps";
import { linksFromRelations } from "../../core/data/links";
import type { Answer } from "../../core/data/merge";
import type { WorkItemRow } from "../../core/data/types";
import { workItemKey } from "./collections";
import type { DataLayer } from "./dataLayer";
import { withFeature } from "../../azdo/feature";

// Reads only what the layer lacks (036/FR-003), shares reads in flight and counts the requests
// it saved for the asking feature (FR-008). An id the answer leaves out is removed (FR-005).

export interface WantOptions {
  relations?: boolean;
  /** The feature asking, for the request log. */
  feature: string;
  /** Read even what the layer holds (a refresh looking for changes the feed cannot see). */
  force?: boolean;
}

/** How the items come from the server; the gateway's batch read unless a store injects its own. */
export type ReadFn = (
  org: string,
  ids: readonly number[],
  shape: BatchShape,
) => Promise<BatchItem[]>;

const PROJECT = "System.TeamProject";
/** How long asks are collected before they are merged and sent. */
const COLLECT_MS = 5;

interface Ask {
  ids: readonly number[];
  fields: readonly string[];
  opts: WantOptions;
  resolve: () => void;
  reject: (e: unknown) => void;
}

export class Reader {
  private readonly inFlight = new Map<string, Promise<void>>();

  constructor(
    readonly layer: DataLayer,
    private readonly gateway: Gateway,
    private readonly log: RequestLog,
    private readonly now: () => number = Date.now,
    private readonly readFn: ReadFn = (org, ids, shape) =>
      readWorkItems(this.gateway, org, ids, shape),
  ) {}

  /** One data-layer step for the request log (037/FR-013); the text is built only while the log is on. */
  step(text: () => string): void {
    this.log.step(text, this.now());
  }

  get org(): string {
    return this.layer.org;
  }

  get collections() {
    return this.layer.collections;
  }

  /** Set while the saved copy loads: every read waits for it (036/FR-015). */
  gate: Promise<unknown> | undefined;

  private asks: Ask[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Asks made within one collect window (one macrotask, COLLECT_MS) are merged per shape (relations or
   * fields, forced or not): their ids and fields are read in batches of 200 and every caller resolves
   * when its group is done (FR-019, 006/FR-003).
   */
  want(ids: readonly number[], fields: readonly string[], opts: WantOptions): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.asks.push({ ids, fields, opts, resolve, reject });
      this.timer ??= setTimeout(() => {
        this.timer = undefined;
        const asks = this.asks;
        this.asks = [];
        void this.flushAsks(asks);
      }, COLLECT_MS);
    });
  }

  private async flushAsks(asks: Ask[]): Promise<void> {
    const groups = new Map<string, Ask[]>();
    for (const ask of asks) {
      const k = `${ask.opts.relations === true}|${ask.opts.force === true}`;
      groups.set(k, [...(groups.get(k) ?? []), ask]);
    }
    await Promise.all(
      [...groups.values()].map(async (group) => {
        try {
          await this.readGroup(group);
          for (const a of group) a.resolve();
        } catch (e) {
          for (const a of group) a.reject(e);
        }
      }),
    );
  }

  private async readGroup(group: Ask[]): Promise<void> {
    await this.gate;
    const org = this.layer.org;
    const first = group[0]!.opts;
    const unique = [...new Set(group.flatMap((a) => a.ids))];
    const fields = [...new Set(group.flatMap((a) => a.fields))];
    const held = new Map<number, WorkItemRow>();
    for (const id of unique) {
      const row = this.layer.collections.workItems.get(workItemKey(org, id));
      if (row) held.set(id, row);
    }
    const reads = gaps(first.force ? new Map() : held, unique, fields, first.relations === true);
    let sent = 0;
    const pending = reads.map((read) => {
      const key = readKey(read);
      const shared = this.inFlight.get(key);
      if (shared) return shared;
      sent++;
      // The batch runs under the asking feature: the first asker of a shared read is billed.
      const p = withFeature(first.feature, () => this.run(read, fields)).finally(() =>
        this.inFlight.delete(key),
      );
      this.inFlight.set(key, p);
      return p;
    });
    // Every request a plain read of each caller's ids would have sent and this one did not (FR-008):
    // the requests of the group are the first caller's; the others sent none.
    group.forEach((a, i) => {
      const n = new Set(a.ids).size;
      const saved = Math.ceil(n / BATCH_SIZE) - (i === 0 ? sent : 0);
      for (let j = 0; j < saved; j++)
        this.log.cacheHit(a.opts.feature, this.now(), {
          source: "memory",
          ids: n,
          path: "workitemsbatch",
        });
    });
    await Promise.all(pending);
  }

  private async run(read: Read, wanted: readonly string[]): Promise<void> {
    const shape =
      "fields" in read.shape
        ? { fields: [...new Set([...read.shape.fields, PROJECT])] }
        : read.shape;
    const items = await this.readFn(this.layer.org, read.ids, shape);
    const readAt = this.now();
    const c = this.layer.collections;
    const answers = items.map((item) => ({
      answer: toAnswer(item, readAt, wanted, "expand" in shape),
      project: projectOf(item),
    }));
    const written = c.applyAnswers(answers);
    for (const { answer } of answers) {
      if (answer.relations && written.includes(answer.id)) {
        const rows = linksFromRelations(this.layer.org, answer.id, answer.relations);
        c.removeLinksOf([answer.id]);
        c.applyLinks(rows);
      }
    }
    const got = new Set(items.map((i) => i.id));
    const left = read.ids.filter((id) => !got.has(id));
    c.removeWorkItems(left);
    c.removeLinksOf(left);
  }
}

const projectOf = (item: BatchItem): string => {
  const p = item.fields[PROJECT];
  return typeof p === "string" ? p : "";
};

const readKey = (r: Read) =>
  `${"fields" in r.shape ? `f:${[...r.shape.fields].sort().join(",")}` : "x:relations"}|${[...r.ids].sort((a, b) => a - b).join(",")}`;

// With `$expand` the answer carries every non-empty field; an empty field is absent, so the
// keys of the answer count as asked too, or the gap would never close.
function toAnswer(
  item: BatchItem,
  readAt: number,
  wanted: readonly string[],
  expanded: boolean,
): Answer {
  return {
    id: item.id,
    rev: item.rev,
    fields: item.fields,
    // An expanded item with no relation key has none: held as [], so it is no gap.
    relations: expanded ? (item.relations ?? []) : undefined,
    readAt,
    fieldsAsked: [...new Set([...wanted, ...Object.keys(item.fields)])],
  };
}
