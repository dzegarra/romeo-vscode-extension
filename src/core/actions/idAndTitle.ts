import type { MyWorkList } from "../myWork/model";

// The text "Copy ID and title" puts in the clipboard (017 FR-015). Pure. The type is the name the
// process gives it, never a short or hard-coded one.

/** "<type> <id>: <title>", "PR 4567: Fix the login" */
export function idAndTitle(type: string, id: number, title: string): string {
  return `${type} ${String(id)}: ${title.trim()}`;
}

/** The type and title of an item the sidebar list already holds (a card or one of its rows). */
export function headOfItem(
  list: MyWorkList,
  id: number,
): { type: string; title: string } | undefined {
  for (const g of list.groups) {
    for (const card of [...g.cards.open, ...g.cards.closed, ...g.other.open, ...g.other.closed]) {
      if (card.id === id) return { type: card.type, title: card.title };
      const row = card.rows.find((r) => r.id === id);
      if (row) return { type: row.type, title: row.title };
    }
  }
  return undefined;
}
