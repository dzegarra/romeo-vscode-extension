import { distanceOf, distanceText } from "./distance";
import type { BranchItemWithDistance, Distance, StatusBarEntry, StatusBarInputs } from "./inputs";
import { listedItems } from "./items";

// The status bar item as data (011 data-model.md): text, colour, tooltip. `undefined` hides it
// (FR-012: no connection, list not ready, no branch, no item).

const TITLE_MAX = 40;

const cut = (title: string) =>
  title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title;

const rankOf = (d: Distance): [number, number, number] => {
  switch (d.kind) {
    case "current":
      return [0, 0, 0];
    case "future":
      return [1, d.days, 0];
    case "past":
      return [1, d.days, 1];
    case "none":
      return [2, 0, 0];
  }
};

/** FR-004: the current sprint, then the nearest (future before past), then none; the item named in the branch, then the lower id. */
export function compareItems(a: BranchItemWithDistance, b: BranchItemWithDistance): number {
  const ra = rankOf(a.distance);
  const rb = rankOf(b.distance);
  for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i]! - rb[i]!;
  if (a.named !== b.named) return a.named ? -1 : 1;
  return a.id - b.id;
}

export function buildEntry(inputs: StatusBarInputs): StatusBarEntry | undefined {
  if (!inputs.connected || !inputs.branch || !inputs.cards) return undefined;
  const items: BranchItemWithDistance[] = listedItems(inputs)
    .map((i) => ({ ...i, distance: distanceOf(i.iterationPath, inputs.sprints, inputs.today) }))
    .sort(compareItems);
  const first = items[0];
  if (!first) return undefined;
  const shown = Math.min(items.length, inputs.settings.maxItems);
  const parts = items.slice(0, shown).map((i, n) => {
    const title = n === 0 && inputs.settings.label === "idAndTitle" ? ` ${cut(i.title)}` : "";
    return `$(${i.icon}) #${i.id}${title}`;
  });
  const more = items.length > shown ? ` +${items.length - shown}` : "";
  return {
    items,
    shown,
    text: parts.join(" ") + more,
    accessibilityLabel: `Items of branch ${inputs.branch.branch}: ${items.map((i) => `#${i.id}`).join(", ")}`,
    ...(first.color ? { color: first.color } : {}),
    tooltip: {
      lines: items.map((i) => ({
        id: i.id,
        typeName: i.typeName,
        title: i.title,
        state: i.state,
        ...(i.assignee ? { assignee: i.assignee.displayName } : {}),
        distance: distanceText(i.distance),
      })),
    },
    branch: inputs.branch.branch,
  };
}
