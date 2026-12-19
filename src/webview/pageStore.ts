// The page side of the page channel (037 plan "Page store"): one Zustand store per page holds the
// last model. A whole model goes through `replaceEqualDeep`, so the parts that did not change keep
// their objects and a component that selects one part does not redraw for the rest.

import type { ReactNode } from "react";
import { produce } from "immer";
// The light entry: no text diffs (diff-match-patch), a patch of ours never needs them.
import { patch as applyDelta, type Delta } from "jsondiffpatch";
import { replaceEqualDeep } from "@tanstack/query-core";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";
import {
  isPageMeasureMessage,
  isPageModelMessage,
  type PageModelMessage,
  type PageRendersMessage,
  type PageResyncMessage,
} from "./protocol.ts";

const REPORT_MS = 10_000;

// Render counts (T004, FR-001): held in the module, counted only while the host says `measure on`,
// posted as `renders` every 10 s and reset.
let measuring = false;
let counts: Record<string, number> = {};
let timer: ReturnType<typeof setInterval> | undefined;

function setMeasuring(on: boolean, post: (message: PageRendersMessage) => void): void {
  if (on === measuring) return;
  measuring = on;
  counts = {};
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  if (!on) return;
  timer = setInterval(() => {
    if (Object.keys(counts).length === 0) return;
    const sent = counts;
    counts = {};
    post({ type: "renders", counts: sent });
  }, REPORT_MS);
}

/** For tests (056 T005): counts renders from now on, with no host message and no 10 s report; off stops and forgets. */
export function measureRenders(on: boolean): void {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  measuring = on;
  counts = {};
}

/** For tests: the counts so far, and starts again from zero. */
export function takeRenderCounts(): Record<string, number> {
  const taken = counts;
  counts = {};
  return taken;
}

/**
 * Counts a render of the component that holds it under `id` (a name, never content); free when not measuring. It counts
 * its own renders (its parent drew it again), not a Profiler's commits: a bar drawn inside a lane does not count the lane.
 */
export function RenderCount({ id, children }: { id: string; children?: ReactNode }): ReactNode {
  if (measuring) counts[id] = (counts[id] ?? 0) + 1;
  return children;
}

export interface PageState<M> {
  model: M | undefined;
  /** The `seq` of the last message taken; -1 before the first one. */
  seq: number;
}

export interface PageStore<M> {
  store: StoreApi<PageState<M>>;
  /** Takes a host message if it is a page message; false for any other (the page's own handlers). */
  receive: (message: unknown) => boolean;
  /** `usePage(selector)`: the selected part of the model; re-renders only when it changes. */
  usePage: <T>(selector: (model: M) => T) => T | undefined;
}

/** Whether `message` has the shape of the page channel (`type` model/patch), valid or not. */
function isChannelShape(message: unknown): boolean {
  if (typeof message !== "object" || message === null) return false;
  const type = (message as Record<string, unknown>)["type"];
  return type === "model" || type === "patch";
}

export function createPageStore<M>(
  post: (message: PageResyncMessage | PageRendersMessage) => void,
): PageStore<M> {
  const store = createStore<PageState<M>>(() => ({ model: undefined, seq: -1 }));

  const resync = (): void => {
    const { seq } = store.getState();
    post(seq < 0 ? { type: "resync" } : { type: "resync", have: seq });
  };

  /** A whole model is always valid, whatever its `seq` (a gap only matters for a patch). */
  const takeModel = (seq: number, model: M): void => {
    const previous = store.getState().model;
    store.setState({
      model: previous === undefined ? model : replaceEqualDeep(previous, model),
      seq,
    });
  };

  const receive = (message: unknown): boolean => {
    if (isPageMeasureMessage(message)) {
      setMeasuring(message.on, post);
      return true;
    }
    if (!isChannelShape(message)) return false;
    if (!isPageModelMessage(message)) {
      resync(); // garbled
      return true;
    }
    const m: PageModelMessage = message;
    if (m.type === "model") {
      takeModel(m.seq, m.model as M);
      return true;
    }
    const { model, seq } = store.getState();
    if (model === undefined || m.base !== seq) {
      resync(); // a gap, or a page that has no model yet
      return true;
    }
    try {
      // Only the touched paths get new objects; the rest of the model keeps its identity.
      const next = produce(model, (draft) => {
        applyDelta(draft, m.delta as Delta);
      }) as M;
      store.setState({ model: replaceEqualDeep(model, next), seq: m.seq });
    } catch {
      resync(); // a delta that does not fit
    }
    return true;
  };

  const usePage = <T>(selector: (model: M) => T): T | undefined =>
    useStore(store, (s) => (s.model === undefined ? undefined : selector(s.model)));

  return { store, receive, usePage };
}
