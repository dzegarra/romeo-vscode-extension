import {
  SECTION_ORDER,
  type SectionCategory,
} from "../../webview/components/StatusSection/sections";
import type { WorkItemCard } from "./model";

// The status sections inside a sprint group (004/FR-016): by state category, in the order of
// SECTION_ORDER; a section with no card is dropped; each keeps the order of its cards (FR-006).
// The closed fold (FR-007) is not a section.

export interface StatusSection {
  category: SectionCategory;
  cards: WorkItemCard[];
}

export function statusSections(cards: readonly WorkItemCard[]): StatusSection[] {
  return SECTION_ORDER.map((category) => ({
    category,
    cards: cards.filter((c) => c.category === category),
  })).filter((s) => s.cards.length > 0);
}
