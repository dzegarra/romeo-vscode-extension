import { Emitter } from "../core/emitter";
import {
  afterList,
  changedIds,
  markAllSeen,
  markSeen,
  sameSeen,
  type SeenRevisions,
} from "../core/myWork/seen";
import type { MyWorkState } from "./myWorkStore";
import type { StateStorage } from "./sidebarStore";

// The "changed" dots of the sprint list (004 T024, FR-017; 006 T018, FR-013): the revisions the
// user has seen, per organization in the global state (personal, per machine, never sent
// anywhere), only as item id → revision. Fed by the list the cycles read: no request of its own.

/** `myWork.seen:<org>`, lower case. */
export const seenKey = (org: string): string => `myWork.seen:${org}`.toLowerCase();

const isSeen = (v: unknown): v is SeenRevisions =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.values(v).every((r) => typeof r === "number" && Number.isInteger(r));

export interface SeenDeps {
  myWork: {
    readonly state: MyWorkState;
    onDidChange(l: (s: MyWorkState) => void): { dispose(): void };
  };
  storage: StateStorage;
}

export class SeenStore {
  private readonly emitter = new Emitter<ReadonlySet<number>>();
  readonly onDidChange = this.emitter.event;
  private dots: ReadonlySet<number> = new Set();
  private readonly subscription: { dispose(): void };

  constructor(private readonly deps: SeenDeps) {
    this.subscription = deps.myWork.onDidChange(() =>
      this.update((list, seen, me) => afterList(list, seen, me)),
    );
    this.update((list, seen, me) => afterList(list, seen, me));
  }

  /** The listed items with a dot. */
  get changed(): ReadonlySet<number> {
    return this.dots;
  }

  /** The user selected or opened the card of `id`. */
  seen(id: number): void {
    this.update((list, seen) => markSeen(list, seen, id));
  }

  /** **Mark all as seen** (`romeo-azdo.myWork.markAllSeen`). */
  markAll(): void {
    this.update((list) => markAllSeen(list));
  }

  dispose(): void {
    this.subscription.dispose();
    this.emitter.dispose();
  }

  private update(
    next: (
      list: Extract<MyWorkState, { kind: "ready" }>["data"]["list"],
      seen: SeenRevisions,
      meId: string,
    ) => SeenRevisions,
  ): void {
    const s = this.deps.myWork.state;
    if (s.kind !== "ready") {
      this.set(new Set());
      return;
    }
    const { list, connection, me } = s.data;
    const key = seenKey(connection.org);
    const stored = this.deps.storage.get<unknown>(key);
    const before = isSeen(stored) ? stored : {};
    const after = next(list, before, me.id);
    if (!sameSeen(before, after))
      void Promise.resolve(this.deps.storage.update(key, after)).catch(() => undefined);
    this.set(changedIds(list, after, me.id));
  }

  private set(dots: ReadonlySet<number>): void {
    const same = dots.size === this.dots.size && [...dots].every((id) => this.dots.has(id));
    this.dots = dots;
    if (!same) this.emitter.fire(dots);
  }
}
