import * as vscode from "vscode";
import { withDefaultFeature } from "../azdo/feature";
import type { BatchItem } from "../azdo/batch";
import type { UpdateStateResult } from "../azdo/endpoints/wit";
import { afterMove } from "../core/fill/afterMove";
import { labelIn } from "../core/process/fieldLabels";
import {
  applicableEntries,
  clearCandidates,
  resolveReferenceName,
  type AppliedEntry,
  type FieldInfo,
} from "../core/fill/entries";
import type { FillEntry } from "../core/fill/settings";
import { readSource, type FillSourceContext } from "../vscode/fillSources";
import type { WriteDeps } from "./menu";

// Fill field value… (029 US1, FR-005..FR-007): reads the source, asks in an input box, writes what
// the user confirms with a revision test. The same box is opened by 025's fix and after a move.

export interface FillDeps {
  /** The item's fresh read, and what happens to an item the write returned (the same as Change state). */
  write: Pick<WriteDeps, "read" | "applied" | "error">;
  /** `romeo-azdo.fill.fields`, parsed. */
  entries: () => readonly FillEntry[];
  /** The fields of a type (cached metadata); unread: undefined, and no entry applies. */
  typeFields: (type: string) => Promise<readonly FieldInfo[] | undefined>;
  /** What the sources need besides the item; absent: not connected. */
  context: (item: BatchItem) => Promise<Omit<FillSourceContext, "item"> | undefined>;
  /** Where a state stands in its type (`statePosition`); absent: unknown, nothing counts as reopened. */
  positionOf?: (type: string, state: string) => number | undefined;
  /** The write (API-WI-16): tests the revision of the item. */
  writeField: (
    item: BatchItem,
    referenceName: string,
    value: string | undefined,
  ) => Promise<UpdateStateResult>;
}

export const STATUS_MS = 5000;

const text = (item: BatchItem, name: string): string => {
  const v = item.fields[name];
  return typeof v === "string" ? v : "";
};

/** The entries that apply to a fresh item (unread type fields: none). */
export async function fillChoices(deps: FillDeps, item: BatchItem): Promise<AppliedEntry[]> {
  const entries = [...deps.entries()];
  if (entries.length === 0) return [];
  const type = text(item, "System.WorkItemType");
  const fields = await deps.typeFields(type);
  return applicableEntries(
    entries,
    { type, state: text(item, "System.State"), values: item.fields },
    fields ? [...fields] : undefined,
  );
}

/** Fill from the menu: one entry opens the box, several ask which. */
export async function fillWorkItem(deps: FillDeps, id: number): Promise<void> {
  let item: BatchItem | undefined;
  try {
    item = await deps.write.read(id);
  } catch (e) {
    deps.write.error(`#${String(id)} could not be read: ${messageOf(e)}`);
    return;
  }
  if (!item) {
    deps.write.error(`#${String(id)} could not be read.`);
    return;
  }
  const choices = await fillChoices(deps, item);
  if (choices.length === 0) {
    void vscode.window.showInformationMessage(`Nothing to fill on #${String(id)}.`);
    return;
  }
  let chosen: AppliedEntry | undefined = choices[0];
  if (choices.length > 1) {
    const picked = await vscode.window.showQuickPick(
      choices.map((c) => ({ label: `Fill ${c.label}`, choice: c })),
      { title: `#${String(id)}`, placeHolder: "Select a field to fill" },
    );
    chosen = picked?.choice;
  }
  if (chosen) await openFillBox(deps, item, chosen);
}

/** 025's "Clear <field>" fix: confirms on a fresh read, then removes the value. */
export async function clearFix(deps: FillDeps, id: number, field: string): Promise<void> {
  let item: BatchItem | undefined;
  try {
    item = await deps.write.read(id);
  } catch (e) {
    deps.write.error(`#${String(id)} could not be read: ${messageOf(e)}`);
    return;
  }
  if (!item) {
    deps.write.error(`#${String(id)} could not be read.`);
    return;
  }
  const type = text(item, "System.WorkItemType");
  const fields = await deps.typeFields(type);
  const wanted = (fields ? resolveReferenceName(field, [...fields]) : undefined) ?? field;
  const applied = clearCandidates(
    [...deps.entries()],
    { type, state: text(item, "System.State"), values: item.fields },
    fields ? [...fields] : undefined,
  ).find((c) => c.referenceName.toLowerCase() === wanted.toLowerCase());
  if (!applied) {
    void vscode.window.showInformationMessage(
      `Nothing to clear in ${labelIn(fields, field)} on #${String(id)}.`,
    );
    return;
  }
  await clearField(deps, item, applied);
}

/** 025's "Fill <field>" fix: opens the box for the entry of that field on a fresh read. */
export async function fillFix(deps: FillDeps, id: number, field: string): Promise<void> {
  let item: BatchItem | undefined;
  try {
    item = await deps.write.read(id);
  } catch (e) {
    deps.write.error(`#${String(id)} could not be read: ${messageOf(e)}`);
    return;
  }
  if (!item) {
    deps.write.error(`#${String(id)} could not be read.`);
    return;
  }
  const fields = await deps.typeFields(text(item, "System.WorkItemType"));
  const name = (n: string) => (fields ? resolveReferenceName(n, [...fields]) : undefined) ?? n;
  const wanted = name(field).toLowerCase();
  const applied = (await fillChoices(deps, item)).find(
    (c) => c.referenceName.toLowerCase() === wanted,
  );
  if (!applied) {
    void vscode.window.showInformationMessage(
      `Nothing to fill in ${labelIn(fields, field)} on #${String(id)}.`,
    );
    return;
  }
  await openFillBox(deps, item, applied);
}

/**
 * After the extension moved an item (029 US2): `after` is what the PATCH returned. A Fill outcome
 * opens the box on it (its revision); the move is done, so Escape leaves it moved. Clear
 * (US3, an item moved back) asks the same confirmation as the alert's fix.
 */
export async function offerAfterMove(
  deps: FillDeps,
  before: { type: string; state: string },
  after: BatchItem,
): Promise<void> {
  const entries = [...deps.entries()];
  if (entries.length === 0) return;
  const type = text(after, "System.WorkItemType") || before.type;
  const fields = await deps.typeFields(type);
  const result = afterMove(
    entries,
    before,
    { type, state: text(after, "System.State"), values: after.fields },
    deps.positionOf ?? (() => undefined),
    fields ? [...fields] : undefined,
  );
  if (result.action === "fill") await openFillBox(deps, after, result.applied);
  else if (result.action === "clear") await clearField(deps, after, result.applied);
}

const valueOf = (v: unknown): string =>
  typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : JSON.stringify(v);

/**
 * Clear (029 US3, FR-005): a modal confirmation that shows the value it removes, then one write
 * that removes the field with a revision test. Nothing is written without the "Clear" answer.
 */
export async function clearField(
  deps: FillDeps,
  item: BatchItem,
  applied: AppliedEntry,
): Promise<"written" | "cancelled" | "failed"> {
  const { entry, referenceName, label } = applied;
  const current = item.fields[referenceName];
  const answer = await vscode.window.showWarningMessage(
    `Clear "${label}" of #${String(item.id)}?`,
    {
      modal: true,
      detail: `It is ${valueOf(current)}. This removes the value in Azure DevOps; a new one is proposed when the item is ${entry.states.length ? entry.states.join(" or ") : "in a listed state"} again.`,
    },
    "Clear",
  );
  if (answer !== "Clear") return "cancelled";
  let result: UpdateStateResult;
  try {
    result = await deps.writeField(item, referenceName, undefined);
  } catch (e) {
    deps.write.error(`#${String(item.id)} was not changed: ${messageOf(e)}`);
    return "failed";
  }
  if (result.ok) {
    await deps.write.applied(result.item);
    vscode.window.setStatusBarMessage(`#${String(item.id)}: ${label} cleared`, STATUS_MS);
    return "written";
  }
  return failedWrite(deps, item, result);
}

/**
 * Reads the entry's source (with a progress indicator), opens the box and writes. `item` is the
 * item as last read (its revision is tested). Escape writes nothing.
 */
export async function openFillBox(
  deps: FillDeps,
  item: BatchItem,
  applied: AppliedEntry,
): Promise<"written" | "cancelled" | "failed"> {
  const { entry, referenceName, label } = applied;
  const base = await deps.context(item);
  if (!base) {
    deps.write.error("Not connected.");
    return "failed";
  }
  const proposed = await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Window,
      title: `Reading the value of ${label}…`,
    },
    () =>
      withDefaultFeature("fill field", () =>
        readSource(entry, {
          ...base,
          item: {
            id: item.id,
            type: text(item, "System.WorkItemType"),
            state: text(item, "System.State"),
            referenceName,
          },
        }),
      ),
  );
  const value = await vscode.window.showInputBox({
    title: `"${label}" of #${String(item.id)}`,
    value: proposed.value ?? "",
    valueSelection: [0, (proposed.value ?? "").length],
    prompt: proposed.note,
    ignoreFocusOut: true,
    validateInput: (v) => (v.trim() === "" ? "A value is needed" : undefined),
  });
  if (value === undefined) return "cancelled";
  let result: UpdateStateResult;
  try {
    result = await deps.writeField(item, referenceName, value.trim());
  } catch (e) {
    deps.write.error(`#${String(item.id)} was not changed: ${messageOf(e)}`);
    return "failed";
  }
  if (result.ok) {
    await deps.write.applied(result.item);
    vscode.window.setStatusBarMessage(
      `#${String(item.id)}: ${label} set to ${value.trim()}`,
      STATUS_MS,
    );
    return "written";
  }
  return failedWrite(deps, item, result);
}

/** A refused or conflicting write: tells it, reads the item again on a conflict. */
async function failedWrite(
  deps: FillDeps,
  item: BatchItem,
  result: Extract<UpdateStateResult, { ok: false }>,
): Promise<"failed"> {
  if (result.error.kind === "conflict") {
    deps.write.error(
      `#${String(item.id)} changed in Azure DevOps meanwhile: nothing was written. Try again.`,
    );
    try {
      const again = await deps.write.read(item.id);
      if (again) await deps.write.applied(again);
    } catch {
      // The next refresh reads it.
    }
    return "failed";
  }
  deps.write.error(
    `#${String(item.id)} was not changed: ${result.error.kind === "refused" ? result.error.message : "refused"}`,
  );
  return "failed";
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
