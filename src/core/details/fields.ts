import type {
  DetailsViewModel,
  FieldGroupModel,
  FieldRowModel,
} from "../../webview/detailsProtocol";
import type { FieldRoles } from "../process/model";
import { fullDate, shortDate } from "./dates";
import type { DetailsInputs, FieldMeta } from "./inputs";

// The Details box (012/FR-006): the groups of the type's form with the fields that have a value,
// a History group, then the other fields behind "Show N more fields". Pure.

type Item = NonNullable<DetailsInputs["item"]>;
type Fields = DetailsViewModel["fields"];

/** A field value as text, or undefined when it is empty or has no readable form. */
export function fieldText(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() === "" ? undefined : value.trim();
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : undefined;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object" && value !== null) {
    const name = (value as Record<string, unknown>)["displayName"];
    return typeof name === "string" && name.trim() !== "" ? name.trim() : undefined;
  }
  return undefined;
}

const lastSegment = (ref: string): string => ref.slice(ref.lastIndexOf(".") + 1);

/** Shown elsewhere (header, state bar, main column) or noise: never in the "other" list. */
const HANDLED = new Set(
  [
    "System.Id",
    "System.Rev",
    "System.Title",
    "System.AssignedTo",
    "System.Tags",
    "System.State",
    "System.WorkItemType",
    "System.AreaPath",
    "System.IterationPath",
    "System.CreatedBy",
    "System.CreatedDate",
    "System.ChangedBy",
    "System.ChangedDate",
    "System.Parent",
  ].map((n) => n.toLowerCase()),
);

const ROLE_ORDER: (keyof FieldRoles)[] = ["effort", "order", "activity", "remainingWork", "team"];

/** A datetime with no time of day (midnight UTC): a date-only field such as a start or due date. */
const isDateOnly = (iso: string): boolean => /T00:00:00(?:\.0+)?Z$/.test(iso);

const person = (value: unknown, now: number, at?: string): FieldRowModel["value"] | undefined => {
  const name = fieldText(value);
  if (name === undefined) return undefined;
  const image =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)["imageUrl"]
      : undefined;
  return {
    kind: "person",
    name,
    ...(typeof image === "string" && image ? { avatar: image } : {}),
    ...(at ? { dateText: shortDate(at, now), dateFull: fullDate(at) } : {}),
  };
};

/** A field value as a row value: a person, a date or text; undefined when it has no value. */
function valueOf(
  raw: unknown,
  meta: FieldMeta | undefined,
  now: number,
): FieldRowModel["value"] | undefined {
  const isObject = typeof raw === "object" && raw !== null;
  if (isObject && typeof (raw as Record<string, unknown>)["displayName"] === "string") {
    return person(raw, now);
  }
  const text = fieldText(raw);
  if (text === undefined) return undefined;
  if (meta?.type === "identity") return { kind: "person", name: text };
  if (meta?.type === "dateTime" && typeof raw === "string" && !Number.isNaN(Date.parse(raw))) {
    const dateOnly = isDateOnly(raw);
    return {
      kind: "date",
      text: shortDate(raw, now, { dateOnly }),
      full: fullDate(raw, { dateOnly }),
    };
  }
  return { kind: "text", text };
}

export function buildFields(item: Item, inputs: DetailsInputs): Fields {
  const { now } = inputs;
  const meta = new Map(inputs.fieldMeta.map((f) => [f.referenceName.toLowerCase(), f]));
  const label = (ref: string, formLabel = "") =>
    formLabel !== "" ? formLabel : (meta.get(ref.toLowerCase())?.name ?? lastSegment(ref));
  const row = (ref: string, formLabel = ""): FieldRowModel | undefined => {
    const value = valueOf(item.fields[ref], meta.get(ref.toLowerCase()), now);
    return value ? { label: label(ref, formLabel), value } : undefined;
  };

  // Created and Changed: the person with the short date, or the date alone.
  const history: FieldRowModel[] = [];
  for (const [by, at, name] of [
    ["System.CreatedBy", "System.CreatedDate", "Created"],
    ["System.ChangedBy", "System.ChangedDate", "Changed"],
  ] as const) {
    const date = fieldText(item.fields[at]);
    const who = person(item.fields[by], now, date) ?? undefined;
    if (who) history.push({ label: name, value: who });
    else if (date) {
      history.push({
        label: name,
        value: {
          kind: "date",
          text: shortDate(date, now),
          full: fullDate(date),
        },
      });
    }
  }

  const shown = new Set<string>();
  const groups: FieldGroupModel[] = [];

  if (inputs.form) {
    for (const g of inputs.form.groups) {
      const rows: FieldRowModel[] = [];
      for (const f of g.fields) {
        shown.add(f.ref.toLowerCase());
        const r = row(f.ref, f.label);
        if (r) rows.push(r);
      }
      if (rows.length > 0) groups.push({ label: g.label, rows });
    }
    if (history.length > 0) groups.push({ label: "History", rows: history });
  } else {
    // No form: today's plain list, without area and iteration (they are in the header).
    const rows: FieldRowModel[] = [];
    shown.add("system.areapath").add("system.iterationpath"); // the team role can be the area
    const roles = inputs.team?.fieldRoles ?? {};
    for (const role of ROLE_ORDER) {
      const ref = roles[role];
      if (!ref || shown.has(ref.toLowerCase())) continue;
      shown.add(ref.toLowerCase());
      const r = row(ref);
      if (r) rows.push(r);
    }
    rows.push(...history);
    const more = otherFields(item, inputs, shown, row);
    rows.push(...more);
    return { groups: rows.length > 0 ? [{ label: "", rows }] : [], more: [] };
  }

  return { groups, more: otherFields(item, inputs, shown, row) };
}

/** The non-rich-text fields with a value that nothing else lists, in the project's field order. */
function otherFields(
  item: Item,
  inputs: DetailsInputs,
  shown: ReadonlySet<string>,
  row: (ref: string, formLabel?: string) => FieldRowModel | undefined,
): FieldRowModel[] {
  const out: FieldRowModel[] = [];
  for (const f of inputs.fieldMeta) {
    const key = f.referenceName.toLowerCase();
    if (HANDLED.has(key) || shown.has(key)) continue;
    // Rich text has its own sections; history is the activity's.
    if (f.type === "html" || f.type === "history") continue;
    const r = row(f.referenceName);
    if (r) out.push(r);
  }
  return out;
}
