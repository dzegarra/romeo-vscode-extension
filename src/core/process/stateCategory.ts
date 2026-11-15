import type { Classified, ProcessModel, StateInfo } from "./model";
import { sameName } from "./names";
import { typeInfo } from "./processModel";

// The category of a (type, state) pair, from the metadata only (002/FR-004), and the
// predicates of FR-005. A state not in the metadata is Unknown: neither open nor closed.

export function stateInfo(model: ProcessModel, type: string, state: string): StateInfo | undefined {
  return typeInfo(model, type)?.states.find((s) => sameName(s.name, state));
}

export function classify(model: ProcessModel, type: string, state: string): Classified {
  return stateInfo(model, type, state)?.category ?? "Unknown";
}

export const isNotStarted = (c: Classified): boolean => c === "Proposed";
export const isInProgress = (c: Classified): boolean => c === "InProgress";
export const isResolved = (c: Classified): boolean => c === "Resolved";
export const isDone = (c: Classified): boolean => c === "Completed";
export const isRemoved = (c: Classified): boolean => c === "Removed";
/** No more work is expected. */
export const isClosed = (c: Classified): boolean => c === "Completed" || c === "Removed";
/** Unknown is not open either (constitution II). */
export const isOpen = (c: Classified): boolean => c !== "Unknown" && !isClosed(c);
export const isUnknown = (c: Classified): boolean => c === "Unknown";
