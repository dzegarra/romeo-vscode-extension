import { withFeature } from "../azdo/feature";
import { Emitter } from "../core/emitter";
import { workItemKey } from "./data/collections";
import type { Reader, ReadFn } from "./data/reader";
import { Readers } from "./data/readers";
import type { WorkItemRow } from "../core/data/types";

// The work items a pull request links to that the list does not hold (018 follow-up, canvas v208):
// read UP FRONT with the pull requests, one batch per load for the ids not held yet, so the badges
// and the team are coloured. An item that is still missing is read once when its hover card opens.
// Held: kept for the session. Deleted or no access: kept as unavailable for the session. A failed
// read is not kept: the next hover reads again (constitution II: never a guess).

const FIELDS = ["System.Title", "System.WorkItemType", "System.State", "System.IterationPath"];
const FEATURE = "pull requests";

export type LinkedEntry =
  | {
      status: "read";
      id: number;
      title: string;
      type: string;
      state: string;
      iterationPath?: string;
    }
  | { status: "reading" | "failed" | "unavailable"; id: number };

export interface LinkedItemsDeps {
  /** The reader of an organization's data layer (036); without it, one over `read` (tests). */
  reader?: (org: string) => Reader;
  read?: ReadFn;
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

function entryOf(b: WorkItemRow): LinkedEntry {
  const path = text(b.fields["System.IterationPath"]);
  return {
    status: "read",
    id: b.id,
    title: text(b.fields["System.Title"]),
    type: text(b.fields["System.WorkItemType"]),
    state: text(b.fields["System.State"]),
    ...(path ? { iterationPath: path } : {}),
  };
}

export class LinkedItemsStore {
  private readonly entries = new Map<number, LinkedEntry>();
  private org = "";
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;

  private readonly readers: Readers;

  constructor(deps: LinkedItemsDeps) {
    this.readers = new Readers(deps);
  }

  /** The rows of these ids once the reader has them; an id with none is deleted or out of reach. */
  private async readRows(org: string, ids: readonly number[]): Promise<WorkItemRow[]> {
    const reader = this.readers.of(org);
    await withFeature(FEATURE, () => reader.want(ids, FIELDS, { feature: FEATURE }));
    reader.layer.touch(ids);
    return ids.flatMap((id) => reader.collections.workItems.get(workItemKey(org, id)) ?? []);
  }

  get value(): ReadonlyMap<number, LinkedEntry> {
    return this.entries;
  }

  private scope(org: string): void {
    if (org === this.org) return;
    this.org = org;
    this.entries.clear();
  }

  /**
   * One batched read of the ids neither held by the list nor cached. No request when there is none.
   * A failed read caches nothing: the hover card reads that item again.
   */
  async readUpFront(org: string, ids: readonly number[], held: ReadonlySet<number>): Promise<void> {
    this.scope(org);
    const wanted = [...new Set(ids)].filter((id) => !held.has(id) && !this.entries.has(id));
    if (wanted.length === 0) return;
    try {
      this.store(wanted, await this.readRows(org, wanted));
    } catch {
      return;
    }
    this.changed.fire(undefined);
  }

  /** The hover card of a missing item opened: one read, unless it is held, read or being read. */
  async readOne(org: string, id: number): Promise<void> {
    this.scope(org);
    const held = this.entries.get(id);
    if (held && held.status !== "failed") return;
    this.entries.set(id, { status: "reading", id });
    this.changed.fire(undefined);
    try {
      this.store([id], await this.readRows(org, [id]));
    } catch {
      this.entries.set(id, { status: "failed", id });
    }
    this.changed.fire(undefined);
  }

  private store(wanted: readonly number[], got: readonly WorkItemRow[]): void {
    const read = new Set<number>();
    for (const b of got) {
      read.add(b.id);
      this.entries.set(b.id, entryOf(b));
    }
    for (const id of wanted) if (!read.has(id)) this.entries.set(id, { status: "unavailable", id });
  }

  dispose(): void {
    this.changed.dispose();
  }
}
