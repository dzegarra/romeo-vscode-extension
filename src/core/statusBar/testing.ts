// Builders for the tests of 011 (inputs over the recorded fixtures of the four projects).

import type { ProjectSlug } from "../../../test/fixtures";
import { ME, listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { WorkItemCard } from "../myWork/model";
import { allCards } from "../../store/sidebarFacts";
import type { StatusBarInputs } from "./inputs";

export const REPO = "repo-1";

/** Inputs of a recorded project: its default team's list, the branch given, `today` fixed. */
export function inputsOf(
  slug: ProjectSlug,
  branch: string | null,
  edit: (cards: WorkItemCard[]) => void = () => undefined,
  today = "2026-11-12",
): StatusBarInputs {
  const list = listOf(slug);
  const cards = allCards(list);
  edit(cards);
  return {
    branch: branch === null ? null : { repoId: REPO, branch },
    cards,
    prs: [],
    process: processModelOf(slug),
    taskTypes: [],
    sprints: list.groups.map((g) => g.sprint),
    meId: ME,
    today,
    settings: { label: "id", maxItems: 3 },
    connected: true,
  };
}

export const link = (card: WorkItemCard | undefined, branch: string) =>
  card?.branchRefs.push({ repoId: REPO, branch });
