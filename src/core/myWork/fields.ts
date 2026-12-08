import { keyOfUnknown } from "../avatars/descriptor";
import type { Person, WorkItem } from "./model";

// Reading System fields of a batch item (constitution I: only System.* by name).

export const str = (w: WorkItem, field: string): string => {
  const v = w.fields[field];
  return typeof v === "string" ? v : "";
};

export const num = (w: WorkItem, field: string | undefined): number | undefined => {
  if (!field) return undefined;
  const v = w.fields[field];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
};

export const parentOf = (w: WorkItem): number | undefined => num(w, "System.Parent");

export function person(w: WorkItem, field: string): Person | undefined {
  const v = w.fields[field];
  if (typeof v !== "object" || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const displayName = typeof o["displayName"] === "string" ? o["displayName"] : "";
  const personKey = keyOfUnknown(o);
  return {
    ...(typeof o["id"] === "string" ? { id: o["id"] } : {}),
    displayName,
    ...(typeof o["uniqueName"] === "string" && o["uniqueName"]
      ? { uniqueName: o["uniqueName"] }
      : {}),
    ...(personKey ? { personKey } : {}),
  };
}

/** When the item last changed state: the one field outside `System.*` the code names (constitution I,
 * exception). Absent on an XML process that drops it: unknown. */
export const STATE_CHANGE_DATE = "Microsoft.VSTS.Common.StateChangeDate";

export const typeOf = (w: WorkItem): string => str(w, "System.WorkItemType");
export const stateOf = (w: WorkItem): string => str(w, "System.State");

/** `System.Tags` is one string, "a; b": the tags in order, trimmed, without empties. */
export function tagsOf(w: WorkItem): string[] {
  return str(w, "System.Tags")
    .split(";")
    .map((t) => t.trim())
    .filter((t) => t !== "");
}
