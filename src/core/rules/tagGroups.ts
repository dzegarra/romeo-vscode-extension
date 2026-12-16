import type { TagGroup } from "./settings";

// Tag groups (025 FR-003, old ALERT-13 made generic): in a group of tags only one may be set; with
// `titleText`, the text in the title and a tag of the group go together. Pure. Every name comes
// from the settings; groups are checked independently.

export interface TagGroupItem {
  /** Undefined: the title was not read, the title checks say nothing (constitution II). */
  title?: string;
  tags: readonly string[];
}

const lower = (text: string): string => text.trim().toLowerCase();

/** One message per broken group, with the group's name (the alert's subject). */
export function tagGroupFindings(
  item: TagGroupItem,
  groups: readonly TagGroup[],
): { group: string; message: string }[] {
  const out: { group: string; message: string }[] = [];
  for (const group of groups) {
    const msg = (message: string) => ({ group: group.name, message });
    const known = new Set(group.tags.map(lower));
    const set = item.tags.filter((t) => known.has(lower(t)));
    if (set.length > 1) {
      out.push(msg(`Has ${set.length} ${group.name} tags (${set.join(", ")}): keep one`));
      continue;
    }
    const text = group.titleText?.trim();
    if (!text || item.title === undefined) continue;
    const inTitle = lower(item.title).includes(lower(text));
    if (inTitle && set.length === 0)
      out.push(
        msg(`Title has "${text}" but no ${group.name} tag (one of ${group.tags.join(", ")})`),
      );
    else if (!inTitle && set.length === 1)
      out.push(msg(`Has the ${group.name} tag ${set[0]} but the title does not have "${text}"`));
  }
  return out;
}

/** One message per broken group. */
export function tagGroupMessages(item: TagGroupItem, groups: readonly TagGroup[]): string[] {
  return tagGroupFindings(item, groups).map((f) => f.message);
}
