// The Fields section's rows (030/FR-004, FR-005): the fields of one type in the order of its form
// (header, then each group of the Details tab as 012 parses it), then the fields the form does not
// show, by label. Pure.

import { HEADER_REFS, type TypeForm } from "../details/form";
import type { GlossaryField } from "./model";

export interface GlossaryFieldInputs {
  /** The project's field list (API-WI-14). */
  projectFields: { referenceName: string; name: string; type: string; isPicklist?: boolean }[];
  /** The fields of the type (API-PROCX-20). */
  typeFields: {
    referenceName: string;
    name?: string;
    alwaysRequired: boolean;
    /** `$expand=all` (API-PROCX-26); `[]` or missing: no readable list. */
    allowedValues?: string[];
  }[];
  /** `parseForm` of the type's form; undefined: unreadable (rows by label, no groups). */
  form: TypeForm | undefined;
}

const byLabel = (a: GlossaryField, b: GlossaryField) =>
  a.label.localeCompare(b.label) || a.referenceName.localeCompare(b.referenceName);

export function glossaryFields(input: GlossaryFieldInputs): GlossaryField[] {
  const project = new Map(input.projectFields.map((f) => [f.referenceName.toLowerCase(), f]));
  const typed = new Map(input.typeFields.map((f) => [f.referenceName.toLowerCase(), f]));

  const row = (ref: string, formLabel: string, group?: string): GlossaryField => {
    const key = ref.toLowerCase();
    const p = project.get(key);
    const t = typed.get(key);
    const picklist = p?.isPicklist === true;
    const values = picklist && t?.allowedValues?.length ? t.allowedValues : undefined;
    return {
      label: formLabel || p?.name || t?.name || ref,
      referenceName: p?.referenceName ?? t?.referenceName ?? ref,
      kind: p?.type ?? "unknown",
      picklist,
      required: t?.alwaysRequired === true,
      ...(group !== undefined ? { group } : {}),
      ...(values ? { values } : {}),
    };
  };

  const seen = new Set<string>();
  const ordered: GlossaryField[] = [];
  const add = (ref: string, formLabel: string, group?: string) => {
    const key = ref.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(row(ref, formLabel, group));
  };

  if (input.form) {
    for (const ref of HEADER_REFS) if (typed.has(ref.toLowerCase())) add(ref, "", "Header");
    for (const g of input.form.groups) for (const f of g.fields) add(f.ref, f.label, g.label);
  }

  const rest: GlossaryField[] = [];
  const before = ordered.length;
  for (const f of input.typeFields) add(f.referenceName, "");
  rest.push(...ordered.splice(before));
  return [...ordered, ...rest.sort(byLabel)];
}
