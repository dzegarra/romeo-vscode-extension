import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { loadFixture } from "../../../test/fixtures";
import { iterationTree, type IterationNode } from "./wit";

const dir = "../../src/core/planner/fixtures";
const names = (n: IterationNode): string[] => [n.name, ...(n.children ?? []).flatMap(names)];

describe("iterationTree (API-TEAM-20)", () => {
  it("asks the whole tree in one request", async () => {
    const { gateway, calls } = makeGateway([{ body: { id: 1, name: "p", hasChildren: false } }]);
    await iterationTree(gateway, "o", "My Project");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/classificationnodes/iterations");
    expect(calls[0]!.url.searchParams.get("$depth")).toBe("10");
  });

  it("returns the recorded Scrum tree: a release node without dates holds the sprints", async () => {
    const answer = loadFixture<IterationNode>(`${dir}/scrum/iteration-tree.json`);
    const { gateway } = makeGateway([{ body: answer }]);
    const root = await iterationTree(gateway, "o", "My Scrum project");
    const release = root.children!.find((c) => c.name === "Release 1")!;
    expect(release.attributes).toBeUndefined();
    expect(release.children!.map((c) => c.name)).toContain("C Sprint 2");
    const c2 = release.children!.find((c) => c.name === "C Sprint 2")!;
    expect(c2.attributes).toEqual({
      startDate: "2026-12-07T00:00:00Z",
      finishDate: "2026-12-25T00:00:00Z",
    });
    expect(c2.path).toBe("\\My Scrum project\\Iteration\\Release 1\\C Sprint 2");
  });

  it("parses the recorded tree of every process", async () => {
    for (const slug of ["basic", "agile", "scrum", "cmmi"]) {
      const answer = loadFixture<IterationNode>(`${dir}/${slug}/iteration-tree.json`);
      const { gateway } = makeGateway([{ body: answer }]);
      const root = await iterationTree(gateway, "o", slug);
      expect(root.hasChildren).toBe(true);
      expect(names(root).length).toBeGreaterThan(1);
    }
  });
});
