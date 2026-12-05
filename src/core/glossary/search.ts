// The glossary search (030/FR-010): runs in the webview on the loaded model. Every filter takes the
// raw query and returns the matching subset; an empty result means "No match" for that section.
// An empty (or blank) query returns the input unchanged. Pure.

import type { BoardBlock, GlossaryField, GlossaryType } from "./model";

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

/** Fields by type: only the rows matching label, reference name, group or a value; types without a match are left out. */
export function filterFields(
  query: string,
  byType: Readonly<Record<string, GlossaryField[]>>,
): Record<string, GlossaryField[]> {
  const q = normalise(query);
  if (!q) return { ...byType };
  const out: Record<string, GlossaryField[]> = {};
  for (const [type, rows] of Object.entries(byType)) {
    const kept = rows.filter((f) => hit(q, f.label, f.referenceName, f.group, ...(f.values ?? [])));
    if (kept.length > 0) out[type] = kept;
  }
  return out;
}

/** Types matching name, reference name or any state name. */
export function filterTypes(query: string, types: readonly GlossaryType[]): GlossaryType[] {
  const q = normalise(query);
  if (!q) return [...types];
  return types.filter((t) => hit(q, t.name, t.referenceName, ...t.states.map((s) => s.name)));
}

/**
 * Board blocks: a block whose team or board matches stays whole; otherwise it keeps only the
 * columns whose name or mapped state name matches, and goes if none does.
 */
export function filterBoards(query: string, blocks: readonly BoardBlock[]): BoardBlock[] {
  const q = normalise(query);
  if (!q) return [...blocks];
  return blocks.flatMap<BoardBlock>((b) => {
    if (hit(q, b.team, b.board)) return [b];
    const columns = b.columns?.filter((c) => hit(q, c.name, ...Object.values(c.states)));
    return columns && columns.length > 0 ? [{ ...b, columns }] : [];
  });
}

/** Tags (or team names) by name. */
export function filterTags(query: string, tags: readonly string[]): string[] {
  const q = normalise(query);
  if (!q) return [...tags];
  return tags.filter((t) => hit(q, t));
}
