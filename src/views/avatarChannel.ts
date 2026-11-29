import type { PersonKey } from "../core/avatars/descriptor";
import { parseAvatarsWanted, type AvatarsHostMessage } from "../webview/avatarMessages";

// The avatar messages of one page (016 T011, plan "Messages"), shared by the three hosts: the page
// asks for the photos of the people it draws, the host answers from `AvatarStore`. No vscode import.

export interface AvatarChannelStore {
  readonly enabled: boolean;
  want(keys: readonly PersonKey[]): void;
  photos(): ReadonlyMap<PersonKey, string>;
  onDidChange(listener: (keys: readonly PersonKey[]) => void): { dispose(): void };
  onDidReset(listener: () => void): { dispose(): void };
}

export interface AvatarChannelDeps {
  store: AvatarChannelStore;
  post: (message: AvatarsHostMessage) => void;
  isVisible: () => boolean;
  /** The user's own key, for "You". */
  me: () => PersonKey | undefined;
}

export class AvatarChannel {
  /** The keys this page asked for: it is given only those, never the whole memory. */
  private asked = new Set<PersonKey>();
  private readonly subscriptions: { dispose(): void }[];

  constructor(private readonly deps: AvatarChannelDeps) {
    this.subscriptions = [
      deps.store.onDidChange((keys) => this.changed(keys)),
      deps.store.onDidReset(() => this.reset()),
    ];
  }

  dispose(): void {
    this.subscriptions.forEach((s) => s.dispose());
  }

  /** An `avatarsWanted` from the page; true when the message was one (handled or ignored). */
  handle(raw: Record<string, unknown>): boolean {
    if (raw["type"] !== "avatarsWanted") return false;
    const message = parseAvatarsWanted(raw);
    // A hidden view's keys are ignored: the page posts them all again when it is shown.
    if (!message || !this.deps.isVisible()) return true;
    for (const key of message.keys) this.asked.add(key);
    this.deps.store.want(message.keys);
    this.post(this.known(message.keys), false);
    return true;
  }

  /** The page is ready (a new page: nothing asked yet). */
  ready(): void {
    this.asked = new Set();
    this.full();
  }

  /** The view became visible again, or photos were enabled for it. */
  shown(): void {
    this.full();
  }

  // --- internals ---

  private known(keys: Iterable<PersonKey>): Record<PersonKey, string | null> {
    const photos = this.deps.store.photos();
    const out: Record<PersonKey, string | null> = {};
    for (const key of keys) {
      const image = photos.get(key);
      if (image) out[key] = image;
    }
    return out;
  }

  private changed(keys: readonly PersonKey[]): void {
    if (!this.deps.isVisible() || !this.deps.store.enabled) return;
    const photos = this.deps.store.photos();
    const out: Record<PersonKey, string | null> = {};
    for (const key of keys) if (this.asked.has(key)) out[key] = photos.get(key) ?? null;
    this.post(out, false);
  }

  /** The memory was emptied or the folder cleared: the page's map is void, and it asks again. */
  private reset(): void {
    this.asked = new Set();
    this.full();
  }

  private full(): void {
    if (!this.deps.isVisible()) return;
    const { store } = this.deps;
    this.deps.post({
      type: "avatars",
      enabled: store.enabled,
      ...(this.deps.me() ? { me: this.deps.me() } : {}),
      photos: store.enabled ? this.known(this.asked) : {},
      full: true,
    });
  }

  private post(photos: Record<PersonKey, string | null>, full: boolean): void {
    if (Object.keys(photos).length === 0 || !this.deps.isVisible()) return;
    this.deps.post({
      type: "avatars",
      enabled: this.deps.store.enabled,
      photos,
      ...(full ? { full } : {}),
    });
  }
}
