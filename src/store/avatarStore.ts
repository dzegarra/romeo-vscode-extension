import { withFeature } from "../azdo/feature";
import { AzdoError } from "../azdo/errors";
import { DISK_FORMAT } from "../azdo/diskCache";
import { descriptorOfIdentity, isIdentityId, readAvatar } from "../azdo/endpoints/avatars";
import type { Gateway } from "../azdo/gateway";
import { avatarOutcome } from "../core/avatars/image";
import { isExpired, HOUR_MS } from "../core/avatars/expiry";
import { isPersonKey, type PersonKey } from "../core/avatars/descriptor";
import { Emitter } from "../core/emitter";

// The photos of the people drawn (016): the keys the pages want, one queue that reads them behind
// the view's data, the memory the pages are given, and the disk copy. No vscode import: the clock,
// timers, gateway, disk and generation source are injected.

/** What is kept for a person; no `image`: the person has no photo. */
export interface KeptAvatar {
  image?: string;
  readAt: number;
}

/** The own folder of the photos (T008): `CacacheStore` fits, `remove` is one key. */
export interface AvatarDisk {
  get(key: string): Promise<{ data: unknown } | undefined>;
  put(key: string, data: unknown, metadata: Record<string, never>): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}

/** The number the windows share through the storage folder: raised before a clear. */
export interface GenerationSource {
  current(): Promise<number>;
  /** Raises it, and returns the new one. */
  bump(): Promise<number>;
  /** Another window (or this one) changed it. */
  onDidChange(listener: () => void): { dispose(): void };
}

export interface AvatarScope {
  org: string;
  /** The signed-in account (any stable id: the connection data's). */
  account: string;
}

export interface AvatarStoreDeps {
  gateway: Gateway;
  disk: AvatarDisk;
  generation: GenerationSource;
  /** The organization and account now, undefined when not connected. */
  scope: () => AvatarScope | undefined;
  /** False: built disabled; the folder is still cleared at start. Default true. */
  enabled?: boolean;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export const QUEUE_DELAY_MS = 500;
export const MAX_IN_FLIGHT = 2;

/** The disk key: organization, account and descriptor (the descriptor keeps its case). */
export const avatarDiskKey = (scope: AvatarScope, key: PersonKey): string =>
  `${DISK_FORMAT}:avatars:${scope.org.toLowerCase()}:${scope.account.toLowerCase()}:${key}`;

const IMAGE_URI = /^data:image\/(png|jpeg|gif|webp);base64,/;

function asKept(data: unknown): KeptAvatar | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const { image, readAt } = data as Partial<KeptAvatar>;
  if (typeof readAt !== "number" || !Number.isFinite(readAt)) return undefined;
  if (image === undefined) return { readAt };
  return typeof image === "string" && IMAGE_URI.test(image) ? { image, readAt } : undefined;
}

const kindOf = (e: KeptAvatar) => (e.image ? "photo" : "none");

/** What is kept for a hand-picked person's identity id (T015): its descriptor, or none (one day). */
interface KeptIdentity {
  descriptor?: PersonKey;
  readAt: number;
}

function asIdentity(data: unknown): KeptIdentity | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const { descriptor, readAt } = data as Partial<KeptIdentity>;
  if (typeof readAt !== "number" || !Number.isFinite(readAt)) return undefined;
  if (descriptor === undefined) return { readAt };
  return isPersonKey(descriptor) ? { descriptor, readAt } : undefined;
}

/** Kept in the avatars folder next to the photos; the identity id is a GUID, so no key collides. */
export const identityDiskKey = (scope: AvatarScope, id: string): string =>
  `${DISK_FORMAT}:avatars:${scope.org.toLowerCase()}:${scope.account.toLowerCase()}:identity:${id.toLowerCase()}`;

/** A descriptor does not change, so it never expires by age: only "none" does, after a day. */
const identityExpired = (e: KeptIdentity, now: number): boolean =>
  e.descriptor === undefined && isExpired("none", e.readAt, now);

/** A job of the queue; one per person at a time (T015 adds the descriptor read here). */
interface Job {
  id: string;
  run: (ctx: Context) => Promise<void>;
}

/** What a job must still match to store its result. */
interface Context {
  org: string;
  session: number;
  generation: number;
}

export class AvatarStore {
  private readonly changed = new Emitter<readonly PersonKey[]>();
  readonly onDidChange = this.changed.event;
  private readonly resets = new Emitter<void>();
  /** The memory was emptied or the folder cleared: the pages' maps are void (post `full`). */
  readonly onDidReset = this.resets.event;
  private readonly memory = new Map<PersonKey, KeptAvatar>();
  /** Identity id (lower case) → what the descriptor read gave (T015). */
  private readonly identities = new Map<string, KeptIdentity>();
  private readonly resolved = new Emitter<void>();
  /** An identity's descriptor became known, or the ones known were forgotten (T015). */
  readonly onDidResolve = this.resolved.event;
  private readonly queue: Job[] = [];
  /** Every read running, of any session: all count for the limit. */
  private readonly inFlight = new Set<{ id: string; session: number }>();
  /** The last `setEnabled`; `enabled` follows it once the clears before it ended. */
  private desired: boolean;
  private chain: Promise<unknown> = Promise.resolve();
  private readonly retryAt = new Map<string, number>();
  private readonly stopped = new Set<string>();
  private active: boolean;
  /** From a sign-in change until the next `connectionChanged`: no read, no kept photo given. */
  private refused = false;
  /** Raised by anything that makes a running job's result unwelcome. */
  private session = 0;
  private scopeId: string | undefined;
  private seenGeneration: number | undefined;
  private timer: unknown;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (h: unknown) => void;
  private readonly subscription: { dispose(): void };

  constructor(private readonly deps: AvatarStoreDeps) {
    this.active = this.desired = deps.enabled ?? true;
    this.now = deps.now ?? Date.now;
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    this.subscription = deps.generation.onDidChange(() => void this.syncGeneration());
    if (!this.active) void this.serial(() => this.clearDisk()).catch(() => undefined);
  }

  get enabled(): boolean {
    return this.active;
  }

  dispose(): void {
    this.subscription.dispose();
    this.stopTimer();
    this.changed.dispose();
    this.resets.dispose();
    this.resolved.dispose();
  }

  /** What the pages draw: the people with a photo. */
  photos(): ReadonlyMap<PersonKey, string> {
    this.checkScope(); // never the photos of another organization or account
    const out = new Map<PersonKey, string>();
    for (const [key, e] of this.memory) if (e.image) out.set(key, e.image);
    return out;
  }

  /** The people drawn in a visible view: given at once what is kept, the rest read behind. */
  want(keys: readonly PersonKey[]): void {
    if (!this.active) return;
    void this.take(keys).catch(() => undefined);
  }

  /** The descriptor read for a hand-picked person's identity id, once known. */
  identityKey(id: string): PersonKey | undefined {
    this.checkScope();
    return this.identities.get(id.toLowerCase())?.descriptor;
  }

  /**
   * Hand-picked people drawn by a visible timeline without a key from the members read (T015):
   * one descriptor read each, through the same queue, kept in the folder. Anything that is not
   * a GUID is ignored; nothing is read while photos are off.
   */
  wantIdentities(ids: readonly string[]): void {
    if (!this.active) return;
    void this.takeIdentities(ids).catch(() => undefined);
  }

  /** Off: queue dropped, memory emptied, folder cleared. On: after every clear before it ended. */
  setEnabled(on: boolean): Promise<void> {
    if (on === this.desired) return this.chain.then(() => undefined);
    this.desired = on;
    if (!on) {
      this.active = false;
      this.emptied();
      return this.serial(() => this.clearDisk());
    }
    return this.serial(async () => {
      if (!this.desired || this.active) return;
      this.active = true;
      this.session++;
      this.resets.fire();
      // The timeline asks again for the descriptors of hand-picked people (T015, T024).
      this.resolved.fire();
    });
  }

  /** Sign-out and "Clear the cache": the memory, the queue and the folder, in every window.
   * Rejects when the folder could not be cleared (the memory is empty anyway). */
  reset(options: { refuse?: boolean } = {}): Promise<void> {
    // The connection still holds the old account until it refreshes: nothing is read for it.
    // `refuse: false`: it has already refreshed, no later event would lift the refusal.
    this.refused = options.refuse ?? true;
    this.stopped.clear();
    this.retryAt.clear();
    this.emptied();
    return this.serial(() => this.clearDisk());
  }

  /** The folder was cleared by someone else (the clear command): forget what is in memory. */
  forget(): void {
    this.emptied();
  }

  /** The host calls it when the connection (organization or account) may have changed. */
  connectionChanged(): void {
    const lifted = this.refused;
    this.refused = false;
    this.checkScope();
    // What was asked while refused was dropped: the pages and the timeline ask again.
    if (lifted) {
      this.resets.fire();
      this.resolved.fire();
    }
  }

  // --- internals ---

  /** One clear (or enable) at a time, in the order asked. */
  private serial(fn: () => Promise<void>): Promise<void> {
    const run = this.chain.then(fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Raised BEFORE the folder is cleared (a read in flight sees it before any write); the
   * folder is cleared even if that fails, and the first failure is reported. */
  private async clearDisk(): Promise<void> {
    let failure: { error: unknown } | undefined;
    try {
      this.seenGeneration = await this.deps.generation.bump();
    } catch (error) {
      failure = { error };
    }
    try {
      await this.deps.disk.clear();
    } catch (error) {
      failure = { error };
    }
    if (failure) throw failure.error;
  }

  /** Session over: results of running reads are discarded; memory and queue are emptied. */
  private emptied(): void {
    this.session++;
    this.dropQueue();
    this.dropMemory();
    this.resets.fire();
  }

  private dropMemory(): void {
    if (this.identities.size > 0) {
      this.identities.clear();
      this.resolved.fire();
    }
    if (this.memory.size === 0) return;
    const keys = [...this.memory.keys()];
    this.memory.clear();
    this.changed.fire(keys);
  }

  private dropQueue(): void {
    this.queue.length = 0;
    this.stopTimer();
  }

  private stopTimer(): void {
    if (this.timer !== undefined) this.clearTimer(this.timer);
    this.timer = undefined;
  }

  /** Another window cleared: drop the memory and what waits; nothing is written back. */
  private async syncGeneration(): Promise<void> {
    const g = await this.deps.generation.current();
    if (this.seenGeneration === g) return;
    this.seenGeneration = g;
    this.emptied();
  }

  /** A change of organization or account empties the memory, the queue and the stops. */
  private checkScope(): AvatarScope | undefined {
    const scope = this.deps.scope();
    const id = scope ? `${scope.org.toLowerCase()}\n${scope.account.toLowerCase()}` : undefined;
    if (id !== this.scopeId) {
      this.scopeId = id;
      this.stopped.clear();
      this.retryAt.clear();
      this.emptied();
    }
    return scope;
  }

  private async take(keys: readonly PersonKey[]): Promise<void> {
    await this.syncGeneration();
    const scope = this.checkScope();
    if (!scope || this.refused) return;
    const stopped = this.stopped.has(scope.org.toLowerCase());
    const ctx = await this.context(scope);
    const given: PersonKey[] = [];
    await Promise.all(
      [...new Set(keys)].map(async (key) => {
        let entry = this.memory.get(key);
        if (!entry) {
          const kept = await this.deps.disk
            .get(avatarDiskKey(scope, key))
            .then((r) => (r ? asKept(r.data) : undefined))
            .catch(() => undefined);
          if (
            kept &&
            (await this.generationIs(ctx)) &&
            this.matches(ctx) &&
            !this.memory.has(key)
          ) {
            this.memory.set(key, kept);
            entry = kept;
            if (kept.image) given.push(key);
          }
          entry ??= this.memory.get(key);
        }
        if (!this.matches(ctx)) return;
        if (entry && !isExpired(kindOf(entry), entry.readAt, this.now())) return;
        if (stopped) return; // the reads stop, what is kept is still given
        this.enqueue({ id: key, run: (c) => this.readPhoto(scope, key, c) });
      }),
    );
    if (given.length) this.changed.fire(given);
  }

  private async takeIdentities(ids: readonly string[]): Promise<void> {
    await this.syncGeneration();
    const scope = this.checkScope();
    if (!scope || this.refused) return;
    const stopped = this.stopped.has(scope.org.toLowerCase());
    const ctx = await this.context(scope);
    let found = false;
    await Promise.all(
      [...new Set(ids.filter(isIdentityId).map((i) => i.toLowerCase()))].map(async (id) => {
        let entry = this.identities.get(id);
        if (!entry) {
          const kept = await this.deps.disk
            .get(identityDiskKey(scope, id))
            .then((r) => (r ? asIdentity(r.data) : undefined))
            .catch(() => undefined);
          if (
            kept &&
            (await this.generationIs(ctx)) &&
            this.matches(ctx) &&
            !this.identities.has(id)
          ) {
            this.identities.set(id, kept);
            entry = kept;
            if (kept.descriptor) found = true;
          }
          entry ??= this.identities.get(id);
        }
        if (!this.matches(ctx)) return;
        if (entry && !identityExpired(entry, this.now())) return;
        if (stopped) return;
        this.enqueue({ id: `identity:${id}`, run: (c) => this.readIdentity(scope, id, c) });
      }),
    );
    if (found) this.resolved.fire();
  }

  private async readIdentity(scope: AvatarScope, id: string, ctx: Context): Promise<void> {
    let descriptor: string | undefined;
    let status = 200;
    try {
      descriptor = await withFeature("avatars", () =>
        descriptorOfIdentity(this.deps.gateway, scope.org, id),
      );
    } catch (e) {
      status = e instanceof AzdoError ? (e.status ?? 0) : 0;
    }
    if (!this.matches(ctx)) return;
    const jobId = `identity:${id}`;
    if (status === 401 || status === 403) {
      this.stopped.add(scope.org.toLowerCase());
      this.dropQueue();
      return;
    }
    if (status !== 200) {
      this.retryAt.set(jobId, this.now() + HOUR_MS);
      return;
    }
    this.retryAt.delete(jobId);
    const entry: KeptIdentity =
      descriptor && isPersonKey(descriptor)
        ? { descriptor, readAt: this.now() }
        : { readAt: this.now() };
    if (!(await this.generationIs(ctx)) || !this.matches(ctx)) return;
    const before = this.identities.get(id);
    this.identities.set(id, entry);
    if (entry.descriptor !== before?.descriptor) this.resolved.fire();
    const diskKey = identityDiskKey(scope, id);
    if (!(await this.generationIs(ctx)) || !this.matches(ctx)) return;
    try {
      await this.deps.disk.put(diskKey, entry, {});
    } catch {
      return;
    }
    if (!(await this.generationIs(ctx))) {
      await this.deps.disk.remove(diskKey).catch(() => undefined);
      if (this.identities.get(id) === entry) {
        this.identities.delete(id);
        this.resolved.fire();
      }
    }
  }

  private async context(scope: AvatarScope, session = this.session): Promise<Context> {
    return {
      org: scope.org,
      session,
      generation: this.seenGeneration ?? (await this.deps.generation.current()),
    };
  }

  private matches(ctx: Context): boolean {
    return this.active && ctx.session === this.session;
  }

  /** One job per person: not while it is queued, running, or waiting an hour after a failure. */
  private enqueue(job: Job): void {
    if (this.running(job.id) || this.queue.some((j) => j.id === job.id)) return;
    if ((this.retryAt.get(job.id) ?? 0) > this.now()) return;
    this.queue.push(job);
    if (this.timer === undefined) this.arm(QUEUE_DELAY_MS);
  }

  /** A read of this session for this person (older sessions' reads do not block it). */
  private running(id: string): boolean {
    for (const r of this.inFlight) if (r.id === id && r.session === this.session) return true;
    return false;
  }

  private arm(ms: number): void {
    this.stopTimer();
    this.timer = this.setTimer(() => {
      this.timer = undefined;
      void this.pump();
    }, ms);
  }

  private async pump(): Promise<void> {
    const scope = this.checkScope();
    if (!scope || this.refused || this.stopped.has(scope.org.toLowerCase()))
      return this.dropQueue();
    while (this.queue.length && this.inFlight.size < MAX_IN_FLIGHT) {
      const { gateway } = this.deps;
      if (gateway.waiting(scope.org) > 0) return this.arm(QUEUE_DELAY_MS);
      const until = gateway.throttledUntil(scope.org);
      if (until !== undefined) return this.arm(Math.max(QUEUE_DELAY_MS, until - this.now()));
      const job = this.queue.shift();
      if (!job) break;
      const running = { id: job.id, session: this.session };
      this.inFlight.add(running); // counted before any await: two pumps cannot exceed the limit
      const ctx = await this.context(scope, running.session);
      void job
        .run(ctx)
        .catch(() => undefined)
        .finally(() => {
          this.inFlight.delete(running);
          if (this.queue.length) void this.pump();
        });
    }
  }

  private async readPhoto(scope: AvatarScope, key: PersonKey, ctx: Context): Promise<void> {
    let status = 200;
    let body: Awaited<ReturnType<typeof readAvatar>>;
    try {
      body = await withFeature("avatars", () => readAvatar(this.deps.gateway, scope.org, key));
      if (!body) status = 404;
    } catch (e) {
      status = e instanceof AzdoError ? (e.status ?? 0) : 0;
    }
    if (!this.matches(ctx)) return;
    const outcome = avatarOutcome(status, body);
    if (outcome.kind === "stop") {
      this.stopped.add(scope.org.toLowerCase());
      this.dropQueue();
      return;
    }
    if (outcome.kind === "retry") {
      this.retryAt.set(key, this.now() + HOUR_MS);
      return;
    }
    this.retryAt.delete(key);
    const entry: KeptAvatar =
      outcome.kind === "photo"
        ? { image: outcome.image, readAt: this.now() }
        : { readAt: this.now() };
    await this.store(scope, key, entry, ctx);
  }

  /** Memory and disk, the generation compared right before each write and again after the disk's. */
  private async store(
    scope: AvatarScope,
    key: PersonKey,
    entry: KeptAvatar,
    ctx: Context,
  ): Promise<void> {
    if (!(await this.generationIs(ctx)) || !this.matches(ctx)) return;
    const before = this.memory.get(key);
    this.memory.set(key, entry);
    if (entry.image !== before?.image) this.changed.fire([key]);
    const diskKey = avatarDiskKey(scope, key);
    if (!(await this.generationIs(ctx)) || !this.matches(ctx)) return;
    try {
      await this.deps.disk.put(diskKey, entry, {});
    } catch {
      return;
    }
    // A clear that began during the write may have missed it.
    if (!(await this.generationIs(ctx))) {
      await this.deps.disk.remove(diskKey).catch(() => undefined);
      if (this.memory.get(key) === entry) {
        this.memory.delete(key);
        this.changed.fire([key]);
      }
    }
  }

  private async generationIs(ctx: Context): Promise<boolean> {
    return (await this.deps.generation.current()) === ctx.generation;
  }
}
