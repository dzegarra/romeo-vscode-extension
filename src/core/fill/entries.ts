// Which fill entry applies to a work item (029 FR-001, FR-007, edge cases). Pure.

import { labelIn } from "../process/fieldLabels";
import type { FillEntry } from "./settings";

/** A field of a type, as fill needs it: its reference name (the Glossary's Reference name), which
 * is what settings name, and its label (the Glossary's Label), which is what texts show. */
export interface FieldInfo {
  referenceName: string;
  label?: string;
}

/** The item as far as fill needs it: values by field reference name. */
export interface FillItem {
  type: string;
  state: string;
  values: Record<string, unknown>;
}

export interface AppliedEntry {
  entry: FillEntry;
  /** Reference name of the entry's field in the item's type. */
  referenceName: string;
  /** The field's label, for texts; the reference name when the type gives none. */
  label: string;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

const listed = (names: string[], name: string): boolean =>
  names.length === 0 || names.some((n) => same(n, name));

/** The type's spelling of a reference name, case ignored; undefined when the type has no such field.
 * Only reference names match: never a field's name or its form label (they differ per process). */
export function resolveReferenceName(name: string, fields: FieldInfo[]): string | undefined {
  return fields.find((f) => same(f.referenceName, name))?.referenceName;
}

export function isEmptyValue(value: unknown): boolean {
  return (
    value === undefined || value === null || (typeof value === "string" && value.trim() === "")
  );
}

/** Entry names this item's type, and the type has the field (unread fields: nothing, II). */
function resolved(
  entry: FillEntry,
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): string | undefined {
  if (!typeFields || !listed(entry.types, item.type)) return undefined;
  return resolveReferenceName(entry.referenceName, typeFields);
}

/** Entries to fill for the item: types and states match, the type has the field, the field is empty.
 * One per field: the first in the list wins. */
export function applicableEntries(
  entries: FillEntry[],
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): AppliedEntry[] {
  const out: AppliedEntry[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const referenceName = resolved(entry, item, typeFields);
    if (!referenceName || !listed(entry.states, item.state)) continue;
    const key = referenceName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (isEmptyValue(item.values[referenceName]))
      out.push({ entry, referenceName, label: labelIn(typeFields, referenceName) });
  }
  return out;
}

/** The entry that applies (first one). */
export function entryFor(
  entries: FillEntry[],
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): AppliedEntry | undefined {
  return applicableEntries(entries, item, typeFields)[0];
}

/** Entries of `clearWhenReopened` for the item's type whose field has a value (state is checked by the caller). */
export function clearCandidates(
  entries: FillEntry[],
  item: FillItem,
  typeFields: FieldInfo[] | undefined,
): AppliedEntry[] {
  const out: AppliedEntry[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const referenceName = resolved(entry, item, typeFields);
    if (!referenceName) continue;
    const key = referenceName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (entry.clearWhenReopened && !isEmptyValue(item.values[referenceName])) {
      out.push({ entry, referenceName, label: labelIn(typeFields, referenceName) });
    }
  }
  return out;
}

/** One text per entry naming `type` whose `referenceName` is not a reference name of the type, for the
 * caller to log once (the entry is then ignored for the type). */
export function unknownFields(entries: FillEntry[], type: string, fields: FieldInfo[]): string[] {
  return entries.flatMap((entry, index) =>
    listed(entry.types, type) && !resolveReferenceName(entry.referenceName, fields)
      ? [
          `fill.fields[${String(index)}]: ${type} has no field with the reference name "${entry.referenceName}": ignored for ${type}. Copy it from the Reference name column of the glossary.`,
        ]
      : [],
  );
}
