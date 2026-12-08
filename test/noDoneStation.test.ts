import { describe, expect, it } from "vitest";
import { sidebarInput } from "../src/core/sidebar/viewModel.test";
import { buildSidebarViewModel } from "../src/core/sidebar/viewModel";
import { known, type PullRequestFact } from "../src/core/sidebar/inputs";
import { AS_OF, branchFacts, pullRequest } from "../src/core/sidebar/testing/facts";
import { buildItemTrack } from "../src/core/track/itemTrack";
import { processModelOf } from "./support/processFixtures";
import { listOf } from "./support/myWorkFixtures";
import { allCards } from "../src/store/sidebarFacts";
import type { ProjectSlug } from "./fixtures";

// 038 SC-001: on the five fixture processes no card, hover or caption shows a "Done" station:
// the last station is "merged", and no next step starts with "Done".

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi", "agile-custom"];

const SCENARIOS: PullRequestFact[][] = [
  [],
  [pullRequest({ id: 1, ci: "failed" })],
  [pullRequest({ id: 2, isDraft: true, publishedAt: undefined, statusId: "draft" })],
  [pullRequest({ id: 3, status: "completed", closedAt: "2026-11-14T10:00:00Z" })],
  [
    pullRequest({ id: 4, approvals: "waiting" }),
    pullRequest({ id: 5, status: "completed", closedAt: "2026-11-14T10:00:00Z" }),
  ],
];

const facts = (prs: PullRequestFact[]) => ({
  mine: known(
    prs.filter((p) => p.mine),
    AS_OF,
  ),
  linked: known(Object.fromEntries(prs.map((p) => [p.key, p])), AS_OF),
});

describe.each(SLUGS)("no Done station on %s (038 SC-001)", (slug) => {
  it("every item track, whatever its pull requests, names the last station merged", () => {
    for (const card of allCards(listOf(slug))) {
      for (const prs of SCENARIOS) {
        const track = buildItemTrack({
          card: { ...card, pullRequestRefs: prs.map((p) => ({ repoId: p.repoId, id: p.id })) },
          process: processModelOf(slug),
          pullRequests: facts(prs),
          branches: branchFacts(),
        });
        const json = JSON.stringify(track);
        expect(json).not.toContain('"id":"done"');
        expect(track.next?.text ?? "").not.toMatch(/^Done/);
        for (const pr of track.prs) expect(pr.stations.at(-1)!.id).toBe("merged");
      }
    }
  });

  it("the sidebar view model carries no Done station or caption", () => {
    const vm = buildSidebarViewModel({
      ...sidebarInput(slug),
      pullRequests: facts(SCENARIOS[4]!),
    });
    const json = JSON.stringify(vm);
    expect(json).not.toContain('"id":"done"');
    expect(json).not.toMatch(/"text":"Done/);
  });
});
