// The glossary search (030/FR-010): runs in the webview on the loaded model. Every filter takes the
// raw query and returns the matching subset; an empty result means "No match" for that section.
// An empty (or blank) query returns the input unchanged. Pure.

import type { GlossaryField, GlossaryType } from "./model";

/** Lowercase, accents and diacritics removed, trimmed. */
export function normalise(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .trim();
}

const hit = (q: string, ...texts: (string | undefined)[]) =>
  texts.some((t) => t !== undefined && normalise(t).includes(q));

/** One work item type's block while searching: the rows to show. */
export interface TypeBlockRows {
  type: GlossaryType;
  states: GlossaryType["states"];
  /** undefined: the fields are not read yet (or could not be). */
  fields: GlossaryField[] | undefined;
}

/**
 * The blocks matching the query (053/FR-011). A block whose work item type name or reference name
 * matches stays whole; otherwise it keeps the state rows whose name or category matches and the
 * field rows whose label or reference name matches. Blocks with no match are left out.
 */
export function filterTypeBlocks(
  query: string,
  types: readonly GlossaryType[],
  fields: Readonly<Record<string, readonly GlossaryField[] | undefined>>,
): TypeBlockRows[] {
  const q = normalise(query);
  const fullBlock = (t: GlossaryType): TypeBlockRows => {
    const f = fields[t.name];
    return { type: t, states: t.states, fields: f ? [...f] : undefined };
  };
  if (!q) return types.map(fullBlock);
  const out: TypeBlockRows[] = [];
  for (const t of types) {
    if (hit(q, t.name, t.referenceName)) {
      out.push(fullBlock(t));
      continue;
    }
    const f = fields[t.name];
    const states = t.states.filter((s) => hit(q, s.name, s.category));
    const rows = (f ?? []).filter((x) => hit(q, x.label, x.referenceName));
    if (states.length > 0 || rows.length > 0)
      out.push({ type: t, states, fields: f ? rows : undefined });
  }
  return out;
}

/** Tags (or team names) by name. */
export function filterTags(query: string, tags: readonly string[]): string[] {
  const q = normalise(query);
  if (!q) return [...tags];
  return tags.filter((t) => hit(q, t));
}
