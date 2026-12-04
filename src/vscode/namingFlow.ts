import { nameSteps, type NamingLists, type ValueMaps } from "../core/naming/fill";
import { patternWarning, type NamePattern } from "../core/naming/pattern";

// The questions of a name template (025 US5): one quick pick per list placeholder with "New <name>…",
// a free-text box for a placeholder without a list. No `vscode` import: the ports below are
// injected, as 007's BranchUi, so the flows of Create branch and Create pull request run in tests.

export type ListPick = { kind: "value"; value: string } | { kind: "new" };

export interface NamingUi {
  /** A quick pick of `values` plus "New <name>…" (`{ kind: "new" }`); undefined when dismissed. */
  pickListValue(o: {
    title: string;
    name: string;
    values: readonly string[];
    preselected?: string;
  }): Promise<ListPick | undefined>;
  /** A free-text box; undefined when dismissed. */
  inputText(o: { title: string; prompt: string; value: string }): Promise<string | undefined>;
}

/** What a flow reads of the naming settings (all resource scope, FR-014). */
export interface NamingSettings {
  lists(): NamingLists;
  valueMaps(): ValueMaps;
  /** Adds the value to `naming.lists[name]` in the workspace settings (Global with no folder). */
  addListValue(name: string, value: string): Promise<void>;
}

export interface NamingPattern {
  pattern(): NamePattern;
}

/** The validation of the final box: a mismatch is a warning, still accepted (FR-017). */
export const mismatchWarning = patternWarning;

/**
 * Asks the list and free-text placeholders of `template` in order; the values by name, or
 * undefined when the user dismissed a step. `{text}` is left for the final box.
 */
export async function askNameValues(
  ui: NamingUi,
  settings: NamingSettings,
  o: {
    template: string;
    known: readonly string[];
    fromBranch?: Readonly<Record<string, string>> | undefined;
  },
): Promise<Record<string, string> | undefined> {
  const steps = nameSteps({
    template: o.template,
    known: o.known,
    lists: settings.lists(),
    valueMaps: settings.valueMaps(),
    fromBranch: o.fromBranch,
  });
  const values: Record<string, string> = {};
  for (const s of steps) {
    if (s.kind === "text") {
      if (s.name === "text") continue;
      const typed = await ui.inputText({
        title: o.template,
        prompt: s.name,
        value: o.fromBranch?.[s.name] ?? "",
      });
      if (typed === undefined) return undefined;
      values[s.name] = typed.trim();
      continue;
    }
    const picked = await ui.pickListValue({
      title: o.template,
      name: s.name,
      values: s.values,
      ...(s.preselected === undefined ? {} : { preselected: s.preselected }),
    });
    if (picked === undefined) return undefined;
    if (picked.kind === "value") {
      values[s.name] = picked.value;
      continue;
    }
    const typed = (
      await ui.inputText({ title: o.template, prompt: `New ${s.name}`, value: "" })
    )?.trim();
    if (typed === undefined || typed === "") return undefined;
    await settings.addListValue(s.name, typed);
    values[s.name] = typed;
  }
  return values;
}
