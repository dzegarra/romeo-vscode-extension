// The label of a field for the texts people read (alerts, prompts, notices). Reference names
// stay the ids in settings and writes; a text shows the label, as the Glossary does (030): the
// form's label, else the field's name, else the reference name itself. Pure.

import type { TypeForm } from "../details/form";

export interface LabelledField {
  referenceName: string;
  label: string;
}

/** The type's fields with their labels; `form` undefined (unread or unreadable): names only. */
export function labelledFields(
  typeFields: readonly { referenceName: string; name?: string }[],
  form: TypeForm | undefined,
): LabelledField[] {
  const formLabels = new Map<string, string>();
  for (const g of form?.groups ?? [])
    for (const f of g.fields) {
      const key = f.ref.toLowerCase();
      if (f.label && !formLabels.has(key)) formLabels.set(key, f.label);
    }
  return typeFields.map((f) => ({
    referenceName: f.referenceName,
    label: formLabels.get(f.referenceName.toLowerCase()) || f.name || f.referenceName,
  }));
}

/** The label of a reference name among a type's fields; the reference name when unknown. */
export function labelIn(
  fields: readonly { referenceName: string; label?: string }[] | undefined,
  referenceName: string,
): string {
  const key = referenceName.trim().toLowerCase();
  return fields?.find((f) => f.referenceName.toLowerCase() === key)?.label || referenceName;
}
