import { distanceOf, distanceText } from "./distance";
import type { BranchItemWithDistance, StatusBarEntry, StatusBarInputs } from "./inputs";
import { listedItems } from "./items";

// The status bar item as data (011 data-model.md): text, colour, tooltip. `undefined` hides it
// (FR-012: no connection, list not ready, no branch, no item).

const TITLE_MAX = 40;

const cut = (title: string) =>
  title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title;

export function buildEntry(inputs: StatusBarInputs): StatusBarEntry | undefined {
  if (!inputs.connected || !inputs.branch || !inputs.cards) return undefined;
  const items: BranchItemWithDistance[] = listedItems(inputs).map((i) => ({
    ...i,
    distance: distanceOf(i.iterationPath, inputs.sprints, inputs.today),
  }));
  const first = items[0];
  if (!first) return undefined;
  const title = inputs.settings.label === "idAndTitle" ? ` ${cut(first.title)}` : "";
  return {
    items,
    shown: 1,
    text: `$(${first.icon}) #${first.id}${title}`,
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
