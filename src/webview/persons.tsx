import { useEffect, useSyncExternalStore } from "react";
import type { PersonCardModel } from "../core/cards/person";
import type { CopyEmailMessage, PersonWantedMessage } from "./personMessages";
import { vsCodeApi } from "./vscode.ts";

// The page's side of the PersonCard data (018 FR-011): `usePerson` asks the host for the card of a
// person (one request per key while the page lives) and holds the answers; a new answer replaces
// the old. The store listens to the page's own `message` events, so no App wiring is needed.

export interface PersonStore {
  want(key: string, name: string): void;
  get(key: string): PersonCardModel | undefined;
  subscribe(key: string, listener: () => void): () => void;
  /** A host message; true when it was a `person` one. */
  receive(data: unknown): boolean;
}

export function createPersonStore(
  post: (message: PersonWantedMessage) => void = (m) => vsCodeApi().postMessage(m),
): PersonStore {
  const cards = new Map<string, PersonCardModel>();
  const asked = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  return {
    want(key, name) {
      if (asked.has(key)) return;
      asked.add(key);
      post({ type: "personWanted", key, name });
    },
    get: (key) => cards.get(key),
    subscribe(key, listener) {
      const set = listeners.get(key) ?? new Set();
      listeners.set(key, set);
      set.add(listener);
      return () => void set.delete(listener);
    },
    receive(data) {
      const m = data as { type?: unknown; key?: unknown; card?: unknown } | undefined;
      if (m?.type !== "person" || typeof m.key !== "string") return false;
      if (typeof m.card !== "object" || m.card === null) return true;
      cards.set(m.key, m.card as PersonCardModel);
      for (const l of listeners.get(m.key) ?? []) l();
      return true;
    },
  };
}

let shared: PersonStore | undefined;
/** The page's store, made on first use and fed by the window's messages. */
export function personStore(): PersonStore {
  if (!shared) {
    const store = (shared = createPersonStore());
    window.addEventListener("message", (e: MessageEvent) => void store.receive(e.data));
  }
  return shared;
}

/** The card of this person, asked when the PersonCard opens: undefined until the host answers. */
export function usePerson(
  key: string | undefined,
  name: string,
  store: PersonStore = personStore(),
): PersonCardModel | undefined {
  useEffect(() => {
    if (key) store.want(key, name);
  }, [store, key, name]);
  return useSyncExternalStore(
    (l) => (key ? store.subscribe(key, l) : () => undefined),
    () => (key ? store.get(key) : undefined),
    () => undefined,
  );
}

/** Asks the host to copy an email to the clipboard. */
export function copyEmail(email: string): void {
  const message: CopyEmailMessage = { type: "copyEmail", email };
  vsCodeApi().postMessage(message);
}
