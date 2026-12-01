import type { FilterGroupId } from "./FilterPanel.tsx";

/** The group the user opened, or `none` when they closed the open one. */
export type OpenGroupChoice = FilterGroupId | "none";

/** The group whose chips are drawn: Type first, a choice not drawn falls back to the first drawn. */
export function shownGroup(
  choice: OpenGroupChoice | undefined,
  drawn: readonly FilterGroupId[],
): FilterGroupId | undefined {
  if (choice === "none") return undefined;
  if (choice !== undefined && drawn.includes(choice)) return choice;
  if (choice === undefined && drawn.includes("type")) return "type";
  return drawn[0];
}

/** What a press on a group's line chooses: the open group closes, another one opens. */
export function nextChoice(
  pressed: FilterGroupId,
  shown: FilterGroupId | undefined,
): OpenGroupChoice {
  return pressed === shown ? "none" : pressed;
}

/** The end of a group's line: how many values show, or how many of them are hidden. */
export function groupSummary(values: readonly { hidden: boolean }[]): {
  text: string;
  bold: boolean;
} {
  const hidden = values.filter((v) => v.hidden).length;
  return hidden === 0
    ? { text: `${values.length} shown`, bold: false }
    : { text: `${hidden} of ${values.length} hidden`, bold: true };
}
