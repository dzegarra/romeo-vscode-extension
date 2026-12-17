import type { BeforeCompletionItem } from "../../webview/detailsProtocol";
import { openPredecessors } from "../links/openPredecessors";
import { parseRelations } from "../links/parseRelations";
import { sameName } from "../process/names";
import { typeInfo } from "../process/processModel";
import { classify, stateInfo } from "../process/stateCategory";
import type { DetailsInputs, TypeRule } from "./inputs";

// "Before completion" (012/FR-012, research R3): what keeps the item from being completed.
// The team rule alerts of the item first (025, old BEFORE-1), then open predecessors, then the empty required fields, then the user's own list of fields
// and tags. Pure. Unknown means silent (constitution II): rules or process that could not be
// read add nothing, and say nothing.
//
// An item already in a Completed or Removed state has nothing left to complete: the list is empty.

type Item = NonNullable<DetailsInputs["item"]>;

const STATE = "System.State";
const COPY_ACTIONS = new Set(["copyValue", "copyFromCurrentUser", "copyFromServerClock"]);

// The id fields of a type's fields list (`alwaysRequired`) are not in an item's field bag: their
// path counterparts are (so an item with a path is not reported empty).
const ID_FIELD_TWIN: Record<string, string> = {
  "System.IterationId": "System.IterationPath",
  "System.AreaId": "System.AreaPath",
};

const isEmpty = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === "string" && v.trim() === "");

const hasValue = (fields: Record<string, unknown>, ref: string): boolean =>
  !isEmpty(fields[ref]) ||
  (ID_FIELD_TWIN[ref] !== undefined && !isEmpty(fields[ID_FIELD_TWIN[ref]]));

/** The `when System.State = S` conditions of a rule: the states it applies to (its `when` ones). */
const stateConditions = (rule: TypeRule): string[] =>
  rule.conditions
    .filter((c) => c.conditionType === "when" && c.field === STATE && typeof c.value === "string")
    .map((c) => c.value as string);

const sameCondition = (
  a: TypeRule["conditions"][number],
  b: TypeRule["conditions"][number],
): boolean =>
  a.conditionType === b.conditionType &&
  a.field === b.field &&
  (a.value ?? "").toLowerCase() === (b.value ?? "").toLowerCase();

/** A copy rule fills the field whenever the make-required rule applies: its conditions are among the latter's. */
const fills = (copy: TypeRule, required: TypeRule): boolean =>
  copy.conditions.every((c) => required.conditions.some((r) => sameCondition(c, r)));

/** Field reference names a process rule makes required to reach a Completed state (R3 (2)). */
function requiredByRules(rules: TypeRule[], completedStates: string[]): string[] {
  const live = rules.filter((r) => !r.isDisabled);
  const out: string[] = [];
  for (const rule of live) {
    if (!stateConditions(rule).some((s) => completedStates.some((c) => sameName(c, s)))) continue;
    for (const a of rule.actions) {
      if (a.actionType !== "makeRequired" || !a.targetField) continue;
      const target = a.targetField;
      const filled = live.some(
        (c) =>
          c !== rule &&
          c.actions.some((x) => COPY_ACTIONS.has(x.actionType) && x.targetField === target) &&
          fills(c, rule),
      );
      if (!filled) out.push(target);
    }
  }
  return out;
}

const splitTags = (raw: unknown): string[] =>
  typeof raw === "string"
    ? raw
        .split(";")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

export function buildBeforeCompletion(
  item: Item,
  inputs: DetailsInputs,
): { items: BeforeCompletionItem[] } {
  const items: BeforeCompletionItem[] = [];
  const process = inputs.process;
  const done = { resolvedCountsAsDone: inputs.resolvedCountsAsDone === true };
  const own = process ? classify(process, item.type, item.state, done) : "Unknown";
  if (own === "Completed" || own === "Removed") return { items };

  // 0. The item's team rule alerts (025): they break an agreement, so they come first.
  for (const alert of inputs.alerts ?? []) items.push({ kind: "alert", message: alert.message });

  // 1. Open predecessors, in id order, with their assignee. Unreadable ones are left out.
  const linked = new Map(inputs.linked.map((l) => [l.id, l]));
  const readable = [...new Set(parseRelations(item.relations).predecessors)]
    .map((id) => linked.get(id))
    .filter((l): l is NonNullable<typeof l> => l !== undefined);
  const { open } = openPredecessors(
    readable.map((l) => ({
      id: l.id,
      ...(process ? { category: classify(process, l.type, l.state, done) } : {}),
    })),
    own,
  );
  for (const id of open) {
    const l = linked.get(id)!;
    const st = process ? stateInfo(process, l.type, l.state) : undefined;
    const color = st?.color ? (st.color.startsWith("#") ? st.color : `#${st.color}`) : undefined;
    items.push({
      kind: "predecessor",
      id,
      title: l.title,
      ...(st
        ? {
            state: {
              name: st.name,
              category: st.category,
              ...(color ? { color } : {}),
            },
          }
        : {}),
      ...(l.assignee?.displayName
        ? {
            assignee: l.assignee.displayName,
            ...(l.assignee.personKey ? { personKey: l.assignee.personKey } : {}),
          }
        : {}),
    });
  }

  // 2. Empty required fields (R3).
  const names = new Map(inputs.fieldMeta.map((f) => [f.referenceName.toLowerCase(), f.name]));
  const display = (ref: string) => names.get(ref.toLowerCase()) ?? ref;
  const seen = new Set<string>();
  const addField = (kind: "requiredField" | "listedField", ref: string) => {
    const key = ref.toLowerCase();
    if (seen.has(key) || hasValue(item.fields, ref)) return;
    seen.add(key);
    items.push({ kind, name: display(ref) });
  };
  const req = inputs.requirements;
  if (req) {
    for (const ref of req.alwaysRequired) addField("requiredField", ref);
    if (req.rules && process) {
      const completed = (typeInfo(process, item.type)?.states ?? [])
        .filter((s) => s.category === "Completed")
        .map((s) => s.name);
      for (const ref of requiredByRules(req.rules, completed)) addField("requiredField", ref);
    }
  }

  // 3. The user's own list: empty fields (a field the type lacks is ignored), missing tags.
  const known = req ? new Set(req.typeFields.map((f) => f.toLowerCase())) : undefined;
  for (const ref of inputs.settings.beforeCompletionFields)
    if (!known || known.has(ref.toLowerCase())) addField("listedField", ref);
  const have = new Set(splitTags(item.fields["System.Tags"]).map((t) => t.toLowerCase()));
  const listed = new Set<string>();
  for (const tag of inputs.settings.beforeCompletionTags) {
    const key = tag.trim().toLowerCase();
    if (!key || have.has(key) || listed.has(key)) continue;
    listed.add(key);
    items.push({ kind: "listedTag", name: tag.trim() });
  }
  // 4. The snoozed team rule alerts (054), muted, after every other row; the soonest end first.
  for (const z of inputs.snoozed ?? [])
    items.push({ kind: "snoozedAlert", message: z.message, until: z.until });
  return { items };
}
