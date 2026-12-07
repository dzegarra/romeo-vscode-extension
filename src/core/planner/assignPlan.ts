// The writes of 035's People and capacity, planned but not run: the identity helpers of an assign (the plan itself
// is `people/assign.ts`, FR-015) and the estimate edit (plan kind `estimate`, FR-016). `test /rev` first; pure.
import {
  restoreField,
  writeRequest,
  type JsonPatchOp,
  type StepLine,
  type WritePlan,
} from "./writes";

/** The value that assigns an item to a person, from a read `System.AssignedTo`: sign-in name, else display name. */
export function identityOf(raw: unknown): string | undefined {
  if (typeof raw === "string") return raw.trim() || undefined;
  if (typeof raw !== "object" || raw === null) return undefined;
  const v = raw as { uniqueName?: unknown; displayName?: unknown };
  const unique = typeof v.uniqueName === "string" ? v.uniqueName.trim() : "";
  const display = typeof v.displayName === "string" ? v.displayName.trim() : "";
  return unique || display || undefined;
}

/** The name shown for a read `System.AssignedTo`. */
export function displayOf(raw: unknown): string | undefined {
  if (typeof raw === "object" && raw !== null) {
    const d = (raw as { displayName?: unknown }).displayName;
    if (typeof d === "string" && d.trim()) return d.trim();
  }
  return identityOf(raw);
}

/** Two identity values name the same person (sign-in names and display names compare without case). */
export const sameIdentity = (a: string | undefined, b: string | undefined): boolean =>
  (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

export interface EstimateInput {
  id: number;
  rev: number;
  /** The estimate field (from the capacity settings or the Effort role). */
  field: string;
  /** The value read just before; none: empty. */
  old?: number;
  /** The new value; null empties the field. */
  value: number | null;
}

const num = (n: number | undefined): string => (n === undefined ? "" : String(n));

/** `[test /rev, add /fields/<field>]`; an empty value removes the field. Written at once, no dialog. */
export function planEstimate(input: EstimateInput): WritePlan {
  const { id, field, old, value } = input;
  const title = `Estimate of #${String(id)}: ${old === undefined ? "none" : String(old)} → ${value === null ? "none" : String(value)}`;
  const none = (refusal: string): WritePlan => ({ title, steps: [], refusal });
  if (value !== null && (!Number.isFinite(value) || value < 0))
    return none("The estimate must be a number, zero or more.");
  if ((value ?? undefined) === old) return none("The estimate is the same.");
  const op: JsonPatchOp =
    value === null
      ? { op: "remove", path: `/fields/${field}` }
      : { op: "add", path: `/fields/${field}`, value };
  const line: StepLine = {
    id,
    field,
    old: num(old),
    new: num(value ?? undefined),
    estimate: {
      ...(old === undefined ? {} : { from: old }),
      ...(value === null ? {} : { to: value }),
    },
  };
  return {
    title,
    steps: [
      {
        request: writeRequest(id, input.rev, [op], `estimate of #${String(id)}`),
        revert: [restoreField(field, old)],
        line,
      },
    ],
  };
}
