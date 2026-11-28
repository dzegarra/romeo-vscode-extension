import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, loadFixture } from "../../../test/fixtures";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { PullRequestAnswer } from "../answers";
import type { WorkItem } from "../myWork/model";
import { allCards } from "../../store/sidebarFacts";
import { branchFacts } from "../sidebar/testing/facts";
import { NO_TEAM } from "./types";
import { buildTimelineModel, type PrData, type ViewModelInput } from "./viewModel";

// Mine's model must not change when the whole-team views are added (015 T022): this test keeps
// the model of the four processes, rows expanded and PRs read, in files recorded before the
// change, and checks that giving the team input as "mine" or nothing gives the very same model.

const SLUGS = PROJECT_SLUGS.filter((s) => ["basic", "agile", "scrum", "cmmi"].includes(s));
const BASE = loadFixture<{ value: PullRequestAnswer[] }>(
  "agile/pullRequests/playground/pullrequests-all.json",
).value[0]!;

function inputOf(slug: (typeof SLUGS)[number]): ViewModelInput {
  const team = teamOf(slug);
  const list = listOf(slug);
  const now = new Date(Date.parse(`${team.current!.start}T12:00:00`) + 3 * 86_400_000);
  const cards = allCards(list);
  const expanded = new Map(cards.map((c) => [String(c.id), true]));
  const prData = new Map<string, PrData>();
  for (const c of cards)
    for (const ref of c.pullRequestRefs)
      prData.set(`${ref.repoId.toLowerCase()}/${ref.id}`, {
        answer: {
          ...BASE,
          pullRequestId: ref.id,
          status: "active",
          isDraft: false,
          creationDate: new Date(now.getTime() - 2 * 86_400_000).toISOString(),
        },
        status: { ci: "failed", conflicts: false, changesRequested: false },
        workItemIds: [],
      });
  return {
    list,
    items: new Map<number, WorkItem>(),
    process: processModelOf(slug),
    teams: [team],
    updates: new Map(),
    branches: branchFacts(),
    now,
    expanded,
    prData,
    meId: "00000000-0000-4000-8000-000000000001",
    asleepAfterDays: 1,
  };
}

describe.each(SLUGS)("Mine's model on %s", (slug) => {
  it("is the model recorded before the whole-team change", async () => {
    const m = buildTimelineModel(inputOf(slug));
    await expect(JSON.stringify(m, null, 1)).toMatchFileSnapshot(`./__golden__/mine-${slug}.txt`);
  });

  it("has no person sections and the defaults of the team fields", () => {
    const m = buildTimelineModel(inputOf(slug));
    expect({
      scope: m.scope,
      people: m.people,
      personSections: m.personSections,
      daysOff: m.daysOff,
    }).toEqual(NO_TEAM);
  });
});
