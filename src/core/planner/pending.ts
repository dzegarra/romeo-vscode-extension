// The writes waiting for Azure DevOps, as the board shows them: the items being written get a pending mark,
// and the card sits where it was dropped until the writes finish. Pure.
import type { WritePlan } from "./writes";

/** The change the board already shows while its writes run: an item in the iteration `path`. */
export interface PendingMove {
  id: number;
  path: string;
}

export interface WritingInfo {
  /** Ids being written, in order: the first names the write. */
  ids: number[];
  done: number;
  total: number;
  title: string;
  moves: PendingMove[];
}

export function writingOf(plan: WritePlan, moves: readonly PendingMove[]): WritingInfo {
  return {
    ids: plan.steps.map((s) => s.request.id),
    done: 0,
    total: plan.steps.length,
    title: plan.title,
    moves: [...moves],
  };
}

/** One write done: `done` grows, never past the total. */
export const advance = (info: WritingInfo): WritingInfo => ({
  ...info,
  done: Math.min(info.total, info.done + 1),
});

/** The ids that carry the pending mark: those written and not yet done. */
export const pendingIds = (info: WritingInfo | undefined): Set<number> =>
  new Set(info ? info.ids.slice(info.done) : []);

/** The optimistic iteration path of an item, or undefined when it is not moving. */
export const pendingPath = (info: WritingInfo | undefined, id: number): string | undefined =>
  info?.moves.find((m) => m.id === id)?.path;

/** The footer line: "Writing #1009 · 3 of 7…". */
export function writingText(info: Pick<WritingInfo, "ids" | "done" | "total">): string {
  const progress = `${String(info.done)} of ${String(info.total)}…`;
  const first = info.ids.at(0);
  return first === undefined ? `Writing · ${progress}` : `Writing #${String(first)} · ${progress}`;
}
