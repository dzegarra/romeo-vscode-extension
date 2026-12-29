import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { PersonKey } from "../core/avatars/descriptor";
import { MAX_AVATAR_KEYS, type AvatarsWantedMessage } from "./avatarMessages";
import { vsCodeApi } from "./vscode.ts";
import { createWantList } from "./wants";

// The page's side of the avatars (016 T017): components register the people they draw, the
// store asks the host for their photos in batches and holds the answers. A photo reaches only the
// components of its person (useSyncExternalStore per key), so the page keeps scroll, focus and folds.

const IMAGE = /^data:image\/(png|jpeg|gif|webp)[;,]/;

export interface AvatarStore {
  /** A component draws `key`; the returned function is its unregistration (reference counted). */
  register(key: PersonKey): () => void;
  /** A host message; anything that is not an `avatars` message is ignored. Returns true if it was one. */
  receive(data: unknown): boolean;
  subscribe(key: PersonKey | undefined, listener: () => void): () => void;
  photo(key: PersonKey | undefined): string | undefined;
  me(): PersonKey | undefined;
}

export function createAvatarStore(
  post: (message: AvatarsWantedMessage) => void = (m) => vsCodeApi().postMessage(m),
): AvatarStore {
  let photos = new Map<PersonKey, string>();
  let me: PersonKey | undefined;
  let enabled = true;
  const wants = createWantList<PersonKey>(
    (keys) => post({ type: "avatarsWanted", keys }),
    MAX_AVATAR_KEYS,
  );
  const listeners = new Map<string, Set<() => void>>();

  const notify = (keys: Iterable<string>) => {
    for (const key of keys) for (const l of listeners.get(key) ?? []) l();
  };

  return {
    register: (key) => wants.register(key),
    receive(data) {
      const m = data as
        | {
            type?: unknown;
            enabled?: unknown;
            me?: unknown;
            photos?: unknown;
            full?: unknown;
          }
        | undefined;
      if (m?.type !== "avatars") return false;
      const entries =
        m.photos && typeof m.photos === "object"
          ? Object.entries(m.photos as Record<string, unknown>)
          : [];
      const changed = new Set<string>([""]);
      if (typeof m.enabled === "boolean") {
        enabled = m.enabled;
        wants.setEnabled(enabled);
      }
      if (m.full === true) {
        for (const k of photos.keys()) changed.add(k);
        photos = new Map();
        me = typeof m.me === "string" ? m.me : undefined;
        wants.resync();
      } else if (typeof m.me === "string") me = m.me;
      for (const [key, value] of entries) {
        if (typeof value === "string" && IMAGE.test(value)) photos.set(key, value);
        else if (value === null) photos.delete(key);
        else continue;
        changed.add(key);
      }
      notify(changed);
      return true;
    },
    subscribe(key, listener) {
      const id = key ?? "";
      const set = listeners.get(id) ?? new Set();
      listeners.set(id, set);
      // Photos depend on `enabled` and "You" on `me`: those notify the "" slot, so every
      // subscriber also listens there (cheap: it only fires on a message).
      const all = listeners.get("") ?? new Set();
      listeners.set("", all);
      set.add(listener);
      all.add(listener);
      return () => {
        set.delete(listener);
        all.delete(listener);
      };
    },
    photo: (key) => (enabled && key ? photos.get(key) : undefined),
    me: () => me,
  };
}

const AvatarContext = createContext<AvatarStore | undefined>(undefined);

/** Gives the components below the page's avatar store; the page passes it host messages. */
export function AvatarProvider({ store, children }: { store: AvatarStore; children: ReactNode }) {
  return <AvatarContext.Provider value={store}>{children}</AvatarContext.Provider>;
}

/** A store of the page, kept for its life. */
export function useAvatarStore(): AvatarStore {
  return useMemo(() => createAvatarStore(), []);
}

/** The `data:` URI of this person's photo, or undefined (no provider, no photo, disabled). Registers the key. */
export function usePhoto(person: PersonKey | undefined): string | undefined {
  const store = useContext(AvatarContext);
  useEffect(() => (store && person ? store.register(person) : undefined), [store, person]);
  return useSyncExternalStore(
    (l) => (store ? store.subscribe(person, l) : () => undefined),
    () => store?.photo(person),
    () => undefined,
  );
}

const PhotoKeysContext = createContext<Readonly<Record<string, PersonKey>> | undefined>(undefined);

/** For a page that names people by another key (the planner: the identity id): the photo key of each person. */
export function PhotoKeysProvider({
  keys,
  children,
}: {
  keys: Readonly<Record<string, PersonKey>>;
  children: ReactNode;
}) {
  return <PhotoKeysContext.Provider value={keys}>{children}</PhotoKeysContext.Provider>;
}

/** The photo key of a person of the page: the provider's (undefined: none known), else the key itself. */
export function usePhotoKey(person: string): PersonKey | undefined {
  const keys = useContext(PhotoKeysContext);
  return keys ? keys[person] : person;
}

/** The user's own key, for "You"; undefined without a provider or before the host sent it. */
export function useMyKey(): PersonKey | undefined {
  const store = useContext(AvatarContext);
  return useSyncExternalStore(
    (l) => (store ? store.subscribe(undefined, l) : () => undefined),
    () => store?.me(),
    () => undefined,
  );
}
