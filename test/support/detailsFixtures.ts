import { projectAnswer, type ProjectSlug } from "../fixtures";
import type { WorkItem } from "../../src/core/myWork/model";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "../../src/core/details/inputs";
import { processModelOf, teamBacklogOf } from "./processFixtures";

// Inputs of the details panel over the recorded fixtures (012): the item of the project, all its
// items as linked items, the process and the default team's backlog.

export function itemsOf(slug: ProjectSlug): WorkItem[] {
  return projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value;
}

export function detailsInputsOf(
  slug: ProjectSlug,
  id: number,
  extra: Partial<DetailsInputs> = {},
): DetailsInputs {
  const all = itemsOf(slug);
  const w = all.find((x) => x.id === id)!;
  const f = (x: WorkItem, k: string) => String(x.fields[k]);
  return {
    item: {
      ...w,
      project: f(w, "System.TeamProject"),
      type: f(w, "System.WorkItemType"),
      state: f(w, "System.State"),
    },
    linked: all
      .filter((x) => x.id !== id)
      .map((x) => ({
        id: x.id,
        type: f(x, "System.WorkItemType"),
        state: f(x, "System.State"),
        title: f(x, "System.Title"),
      })),
    process: processModelOf(slug),
    team: teamBacklogOf(slug),
    sprints: [],
    fieldMeta: [],
    now: Date.UTC(2026, 10, 27, 12, 0, 0),
    settings: DEFAULT_DETAILS_SETTINGS,
    ...extra,
  };
}
