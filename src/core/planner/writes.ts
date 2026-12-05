// What the planner writes to Azure DevOps, planned but not executed: the JSON patch of each work item and the
// values that put it back. Every patch starts with `test /rev` (API-WI-22 pattern), so a newer revision writes
// nothing (412 is a conflict). Pure: the host runs the steps (constitution III).
import type { ChangeLine } from "../../webview/plannerProtocol";

/** One operation of a JSON patch (`application/json-patch+json`). */
export interface JsonPatchOp {
  op: "add" | "replace" | "remove" | "test";
  path: string;
  value?: unknown;
}

/** One PATCH of one work item; `ops` starts with the revision test. */
export interface WriteRequest {
  id: number;
  rev: number;
  ops: JsonPatchOp[];
  /** What it does, for an error message. */
  describe: string;
}

/** A line of the change log before its write: the protocol's `ChangeLine` gets its `rev` from the answer. */
export type StepLine = Omit<ChangeLine, "rev">;

/** A request, the field operations that put the old value back, and its line of the log. */
export interface WriteStep {
  request: WriteRequest;
  /** Field operations only (no revision test): undo tests the revision it read, not this one. */
  revert: JsonPatchOp[];
  line: StepLine;
  /** Every line the step writes, when it writes more than one field (a date step); absent: just `line`. */
  lines?: StepLine[];
}

/** The lines of a step for the change log. */
export const linesOf = (step: WriteStep): StepLine[] => step.lines ?? [step.line];

export interface WritePlan {
  /** Why nothing is written: shown as a message. */
  refusal?: string;
  /** The title of the group in the change log. */
  title: string;
  steps: WriteStep[];
}

export const fieldPath = (field: string): string => `/fields/${field}`;

export const setField = (field: string, value: unknown): JsonPatchOp => ({
  op: "add",
  path: fieldPath(field),
  value,
});

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === "";

/** The operation that puts a field back: its old value, or the removal of the field when it had none. */
export const restoreField = (field: string, old: unknown): JsonPatchOp =>
  isEmpty(old) ? { op: "remove", path: fieldPath(field) } : setField(field, old);

/** `test /rev` first, then the field operations. */
export const withRevTest = (rev: number, ops: readonly JsonPatchOp[]): JsonPatchOp[] => [
  { op: "test", path: "/rev", value: rev },
  ...ops,
];

/** A request whose patch carries the revision test. */
export const writeRequest = (
  id: number,
  rev: number,
  ops: readonly JsonPatchOp[],
  describe: string,
): WriteRequest => ({ id, rev, ops: withRevTest(rev, ops), describe });

/** The last node of an iteration path: `Project\Release\Sprint 4` gives "Sprint 4". */
export const pathName = (path: string): string => path.split("\\").filter(Boolean).at(-1) ?? path;
