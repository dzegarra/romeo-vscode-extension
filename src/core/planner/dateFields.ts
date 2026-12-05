// The date fields the planner writes (033/FR-001): the user names them in a setting, a type uses one only when its
// field list has it with the type `dateTime` (API-PROC-8, API-WI-14). No field name is written in the code (I). Pure.
import { sameName } from "../process/names";

/** The setting `romeo-azdo.planner.dateFields`: reference names; empty or missing = no date writes. */
export interface DateFields {
  start?: string;
  target?: string;
}

/** Per type name, its fields' reference name to field type (`dateTime`, `string`, ...). */
export type TypeFieldTypes = ReadonlyMap<string, ReadonlyMap<string, string>>;

const named = (value: string | undefined): string | undefined => {
  const name = value?.trim();
  return name ? name : undefined;
};

/** Whether the setting names at least one field: when not, the planner never writes dates. */
export const datesEnabled = (setting: DateFields | undefined): boolean =>
  named(setting?.start) !== undefined || named(setting?.target) !== undefined;

/** Whether the type lists the field and it is a date field (case-insensitive, as Azure DevOps compares names). */
export function fieldApplies(
  typeFields: TypeFieldTypes,
  type: string,
  field: string | undefined,
): boolean {
  const ref = named(field)?.toLowerCase();
  if (!ref) return false;
  for (const [name, fields] of typeFields) {
    if (!sameName(name, type)) continue;
    for (const [fieldName, fieldType] of fields) {
      if (fieldName.toLowerCase() === ref) return fieldType === "dateTime";
    }
  }
  return false;
}

/** The fields of the setting that apply to the type; both must be present to write the derived dates. */
export function dateFieldsOf(
  typeFields: TypeFieldTypes,
  type: string,
  setting: DateFields | undefined,
): { start: string; target: string } | undefined {
  const start = named(setting?.start);
  const target = named(setting?.target);
  return start &&
    target &&
    fieldApplies(typeFields, type, start) &&
    fieldApplies(typeFields, type, target)
    ? { start, target }
    : undefined;
}

/** The options panel line for a type that lacks a named field: `<Type> has no <field>`; empty when all apply. */
export function dateFieldProblems(
  typeFields: TypeFieldTypes,
  type: string,
  setting: DateFields | undefined,
): string[] {
  return [setting?.start, setting?.target].flatMap((field) => {
    const name = named(field);
    return name && !fieldApplies(typeFields, type, name) ? [`${type} has no ${name}`] : [];
  });
}
