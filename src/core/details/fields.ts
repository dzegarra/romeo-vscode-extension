import type { DetailsViewModel } from "../../webview/detailsProtocol";
import type { FieldRoles } from "../process/model";
import type { DetailsInputs } from "./inputs";

// The Details box (012/FR-006): area, iteration, the role fields of 002/FR-007, created and
// changed, then the other non-rich-text fields with a value, labelled from field metadata. Pure.

type Item = NonNullable<DetailsInputs["item"]>;
type Field = DetailsViewModel["fields"][number];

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

/** `2026-11-14T18:24:16.403Z` → `2026-11-14 18:24 UTC`; anything else as it is. */
const when = (iso: string): string => {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[1]} ${m[2]} UTC` : iso;
};

/** Shown elsewhere (header, state bar, Details box top) or noise: never in the "other" list. */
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

export function buildFields(item: Item, inputs: DetailsInputs): Field[] {
  const meta = new Map(inputs.fieldMeta.map((f) => [f.referenceName.toLowerCase(), f]));
  const label = (ref: string) => meta.get(ref.toLowerCase())?.name ?? lastSegment(ref);
  const out: Field[] = [];
  const shown = new Set<string>();
  const add = (ref: string, text: string | undefined, name = label(ref)) => {
    shown.add(ref.toLowerCase());
    if (text !== undefined) out.push({ label: name, value: text });
  };

  add("System.AreaPath", fieldText(item.fields["System.AreaPath"]), "Area");
  add("System.IterationPath", fieldText(item.fields["System.IterationPath"]), "Iteration");

  // A role the process lacks has no field: nothing to list (edge case).
  const roles = inputs.team?.fieldRoles ?? {};
  for (const role of ROLE_ORDER) {
    const ref = roles[role];
    if (ref && !shown.has(ref.toLowerCase())) add(ref, fieldText(item.fields[ref]));
  }

  for (const [by, at, name] of [
    ["System.CreatedBy", "System.CreatedDate", "Created"],
    ["System.ChangedBy", "System.ChangedDate", "Changed"],
  ] as const) {
    const who = fieldText(item.fields[by]);
    const date = fieldText(item.fields[at]);
    const text = [who, date ? when(date) : undefined].filter((x) => x !== undefined).join(" · ");
    if (text !== "") out.push({ label: name, value: text });
  }

  for (const f of inputs.fieldMeta) {
    const key = f.referenceName.toLowerCase();
    if (HANDLED.has(key) || shown.has(key)) continue;
    // Rich text has its own sections; history is the activity's.
    if (f.type === "html" || f.type === "history") continue;
    const text = fieldText(item.fields[f.referenceName]);
    if (text !== undefined) out.push({ label: f.name, value: text });
  }
  return out;
}
