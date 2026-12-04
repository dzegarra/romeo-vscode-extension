import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import {
  branchBuilds,
  buildsByIds,
  latestSucceededRun,
  manualBuilds,
  pipelineDefinition,
  pushBuilds,
  succeededPrBuilds,
} from "./builds";
import { branchCommits } from "./git";

const fx = (name: string) =>
  JSON.parse(readFileSync(`test/fixtures/agile/builds/${name}`, "utf8")) as {
    count: number;
    value: unknown[];
  };

describe("branch and CI build reads (API-BLD-9 to 12)", () => {
  it("branchBuilds asks the branch of one repository, newest first", async () => {
    const f = fx("branch-runs-main.json");
    const { gateway, calls } = makeGateway([{ body: f }]);
    const runs = await branchBuilds(gateway, "o", "p", "r1", "refs/heads/main", "2026-11-20", 100);
    expect(runs).toHaveLength(f.count);
    const q = calls[0]!.url.searchParams;
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/build/builds");
    expect(q.get("repositoryId")).toBe("r1");
    expect(q.get("repositoryType")).toBe("TfsGit");
    expect(q.get("branchName")).toBe("refs/heads/main");
    expect(q.get("minTime")).toBe("2026-11-20");
    expect(q.get("$top")).toBe("100");
    expect(q.get("queryOrder")).toBe("queueTimeDescending");
  });

  it("a branch with no runs answers 200 count 0: an empty list", async () => {
    const { gateway } = makeGateway([{ body: { count: 0, value: [] } }]);
    expect(
      await branchBuilds(gateway, "o", "p", "r1", "refs/heads/nope", "2026-11-20", 100),
    ).toEqual([]);
  });

  it("buildsByIds chunks by 100 and joins the answers", async () => {
    const f = fx("builds-by-ids.json");
    const ids = Array.from({ length: 250 }, (_, i) => i + 1);
    const { gateway, calls } = makeGateway([{ body: f }, { body: f }, { body: { value: [] } }]);
    const out = await buildsByIds(gateway, "o", "p", ids);
    expect(calls).toHaveLength(3);
    expect(calls[0]!.url.searchParams.get("buildIds")!.split(",")).toHaveLength(100);
    expect(calls[2]!.url.searchParams.get("buildIds")!.split(",")).toHaveLength(50);
    expect(out).toHaveLength(f.count * 2);
  });

  it("buildsByIds with no ids reads nothing", async () => {
    const { gateway, calls } = makeGateway([]);
    expect(await buildsByIds(gateway, "o", "p", [])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("succeededPrBuilds lists several definitions in one read", async () => {
    const f = fx("succeeded-pr-runs.json");
    const { gateway, calls } = makeGateway([{ body: f }]);
    const out = await succeededPrBuilds(gateway, "o", "p", [1, 3], 10);
    expect(out).toHaveLength(f.count);
    const q = calls[0]!.url.searchParams;
    expect(q.get("definitions")).toBe("1,3");
    expect(q.get("reasonFilter")).toBe("pullRequest");
    expect(q.get("resultFilter")).toBe("succeeded");
    expect(q.get("statusFilter")).toBe("completed");
    expect(q.get("queryOrder")).toBe("finishTimeDescending");
  });

  it("manualBuilds keeps runs on a PR merge ref for the caller to filter", async () => {
    const f = fx("manual-runs.json");
    const { gateway, calls } = makeGateway([{ body: f }]);
    const out = await manualBuilds(gateway, "o", "p", "2026-11-20", 20);
    expect(out).toHaveLength(f.count);
    expect(calls[0]!.url.searchParams.get("reasonFilter")).toBe("manual");
    expect(calls[0]!.url.searchParams.get("$top")).toBe("20");
    expect(out.some((b) => b.sourceBranch?.startsWith("refs/heads/"))).toBe(true);
  });

  it("pushBuilds asks individualCI", async () => {
    const f = fx("push-runs.json");
    const { gateway, calls } = makeGateway([{ body: f }]);
    const out = await pushBuilds(gateway, "o", "p", "2026-11-20", 20);
    expect(out).toHaveLength(f.count);
    expect(calls[0]!.url.searchParams.get("reasonFilter")).toBe("individualCI");
    expect(calls[0]!.url.searchParams.get("minTime")).toBe("2026-11-20");
  });
});

describe("branchCommits (API-GIT-9)", () => {
  it("pages with $skip until a page is shorter than $top", async () => {
    const p1 = fx("branch-commits-page1.json");
    const p2 = fx("branch-commits-page2.json");
    const top = p1.value.length;
    const { gateway, calls } = makeGateway([
      { body: p1 },
      { body: p2 },
      { body: { count: 0, value: [] } },
    ]);
    const out = await branchCommits(
      gateway,
      "o",
      "p",
      "r1",
      "main",
      "2026-11-15T18:52:59Z",
      "2026-12-03T00:00:00Z",
      top,
    );
    expect(out).toHaveLength(p1.value.length + p2.value.length);
    expect(calls).toHaveLength(3);
    const q0 = calls[0]!.url.searchParams;
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/git/repositories/r1/commits");
    expect(q0.get("searchCriteria.itemVersion.version")).toBe("main");
    expect(q0.get("searchCriteria.itemVersion.versionType")).toBe("branch");
    expect(q0.get("searchCriteria.fromDate")).toBe("2026-11-15T18:52:59Z");
    expect(q0.get("searchCriteria.toDate")).toBe("2026-12-03T00:00:00Z");
    expect(q0.get("searchCriteria.$skip")).toBe("0");
    expect(calls[1]!.url.searchParams.get("searchCriteria.$skip")).toBe(String(top));
    expect(calls[2]!.url.searchParams.get("searchCriteria.$skip")).toBe(String(top * 2));
  });

  it("a missing branch (404) throws, so the caller keeps it unknown", async () => {
    const { gateway } = makeGateway([
      { status: 404, body: { typeKey: "GitUnresolvableToCommitException", message: "x" } },
    ]);
    await expect(branchCommits(gateway, "o", "p", "r1", "nope", "a", "b")).rejects.toBeTruthy();
  });
});

describe("latest run and pipeline by name (API-BLD-13)", () => {
  it("latestSucceededRun asks the full ref, one run, and answers its buildNumber", async () => {
    const { gateway, calls } = makeGateway([{ body: fx("latest-succeeded-main.json") }]);
    expect(await latestSucceededRun(gateway, "o", "p", 8, "refs/heads/main")).toBe("20261204.1");
    const q = calls[0]!.url.searchParams;
    expect(q.get("definitions")).toBe("8");
    expect(q.get("branchName")).toBe("refs/heads/main");
    expect(q.get("resultFilter")).toBe("succeeded");
    expect(q.get("statusFilter")).toBe("completed");
    expect(q.get("queryOrder")).toBe("finishTimeDescending");
    expect(q.get("$top")).toBe("1");
  });

  it("a branch with no succeeded run answers count 0: none", async () => {
    const { gateway } = makeGateway([{ body: { count: 0, value: [] } }]);
    expect(await latestSucceededRun(gateway, "o", "p", 8, "refs/heads/x")).toBeUndefined();
  });

  it("pipelineDefinition by name asks includeAllProperties and answers the repository", async () => {
    const { gateway, calls } = makeGateway([{ body: fx("definition-by-name.json") }]);
    const d = await pipelineDefinition(gateway, "o", "p", "main-check-ci");
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/build/definitions");
    expect(calls[0]!.url.searchParams.get("name")).toBe("main-check-ci");
    expect(calls[0]!.url.searchParams.get("includeAllProperties")).toBe("true");
    expect(d).toEqual({
      id: 8,
      name: "main-check-ci",
      repository: {
        id: "a1768e9f-88f0-4188-8d87-944240f13c28",
        name: "playground",
        type: "TfsGit",
      },
      defaultBranch: "refs/heads/main",
    });
  });

  it("an unknown name answers count 0: none", async () => {
    const { gateway } = makeGateway([{ body: { count: 0, value: [] } }]);
    expect(await pipelineDefinition(gateway, "o", "p", "nope")).toBeUndefined();
  });

  it("by id reads the definition; 404 is none", async () => {
    const f = fx("definition-by-name.json") as { value: unknown[] };
    const { gateway, calls } = makeGateway([
      { body: f.value[0] },
      { status: 404, body: { message: "not found" } },
    ]);
    expect((await pipelineDefinition(gateway, "o", "p", 8))?.id).toBe(8);
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/build/definitions/8");
    expect(await pipelineDefinition(gateway, "o", "p", 9)).toBeUndefined();
  });
});
