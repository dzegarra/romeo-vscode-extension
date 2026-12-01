import type { PersonKey } from "../core/avatars/descriptor";
import type { AvatarsHostMessage } from "../webview/avatarMessages";
import type { PersonHostMessage } from "../webview/personMessages";
import { AvatarChannel, type AvatarChannelStore } from "./avatarChannel";
import { PersonChannel, type PersonSource } from "./personChannel";

// The avatar channels of the live pages (016 T016): one `AvatarChannel` per page, made by the
// host that owns the page (the sidebar view, each details panel, the timeline panel). No vscode
// import: the hosts give the page's `post` and visibility.

export interface AvatarLinksDeps {
  store: AvatarChannelStore;
  /** The user's own key (the connection's `subjectDescriptor`), read at each message. */
  me: () => PersonKey | undefined;
  /** 018: what the host holds of a person, and the clipboard; the same links answer `personWanted` and `copyEmail`. */
  person?: { source: PersonSource; copyEmail: (email: string) => void };
}

/** What one host does with its page: before its other handling, and on visibility. */
export interface AvatarLink {
  /**
   * Run first on every raw message of the page. `avatarsWanted` is answered here and true is
   * returned (the host must not handle it again); `ready` starts the page's channel and is
   * passed on (false).
   */
  intercept(raw: unknown): boolean;
  /** The page became visible again. */
  shown(): void;
  dispose(): void;
}

export class AvatarLinks {
  private readonly links = new Set<{ channel: AvatarChannel }>();

  constructor(private readonly deps: AvatarLinksDeps) {}

  /** A channel for one page; the host disposes it with the page. */
  create(
    post: (message: AvatarsHostMessage | PersonHostMessage) => void,
    isVisible: () => boolean,
  ): AvatarLink {
    const { person, ...avatarDeps } = this.deps;
    const entry = { channel: new AvatarChannel({ ...avatarDeps, post, isVisible }) };
    const persons = person ? new PersonChannel({ ...person, post, isVisible }) : undefined;
    this.links.add(entry);
    return {
      intercept: (raw) => {
        if (typeof raw !== "object" || raw === null) return false;
        const message = raw as Record<string, unknown>;
        if (message["type"] === "ready") {
          entry.channel.ready();
          return false;
        }
        return entry.channel.handle(message) || (persons?.handle(message) ?? false);
      },
      shown: () => entry.channel.shown(),
      dispose: () => {
        this.links.delete(entry);
        entry.channel.dispose();
      },
    };
  }

  /** The user's key became known (or changed) after the pages were ready: each posts a `full`. */
  meChanged(): void {
    for (const { channel } of this.links) channel.shown();
  }

  get size(): number {
    return this.links.size;
  }
}
