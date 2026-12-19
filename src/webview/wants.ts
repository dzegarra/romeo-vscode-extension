// A page's list of keys it wants from the host (D9b): components register the keys they draw
// (reference counted), the list asks the host once per microtask in chunks, and never asks again
// for a key it holds or already asked (016 avatars; person cards and later kinds use it too).

export interface WantList<K extends string = string> {
  /** A component draws `key`; the returned function unregisters it (reference counted). */
  register(key: K): () => void;
  /** A full resync: forget what was asked, and ask again for every key still held. */
  resync(): void;
  /** Ask again for every key still held, without forgetting what was asked. */
  requeue(): void;
  /** Gate the flush (e.g. the feature is off); pending keys are kept for the next flush. */
  setEnabled(enabled: boolean): void;
}

export function createWantList<K extends string = string>(
  post: (keys: K[]) => void,
  maxKeys: number,
): WantList<K> {
  const counts = new Map<K, number>();
  const posted = new Set<K>();
  const pending = new Set<K>();
  let enabled = true;
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    if (!enabled) return;
    const keys = [...pending].filter((k) => counts.has(k));
    pending.clear();
    for (let i = 0; i < keys.length; i += maxKeys) {
      const chunk = keys.slice(i, i + maxKeys);
      chunk.forEach((k) => posted.add(k));
      post(chunk);
    }
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  };
  const requeue = () => {
    for (const k of counts.keys()) pending.add(k);
    schedule();
  };

  return {
    register(key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (!posted.has(key)) {
        pending.add(key);
        schedule();
      }
      let done = false;
      return () => {
        if (done) return;
        done = true;
        const n = (counts.get(key) ?? 1) - 1;
        if (n > 0) counts.set(key, n);
        else {
          counts.delete(key);
          pending.delete(key);
        }
      };
    },
    resync() {
      posted.clear();
      requeue();
    },
    requeue,
    setEnabled(value) {
      enabled = value;
    },
  };
}
