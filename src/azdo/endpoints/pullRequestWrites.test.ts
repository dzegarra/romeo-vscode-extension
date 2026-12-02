import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import {
  buildLogLineCount,
  buildLogLines,
  buildTimeline,
  prBuilds,
  projectPrBuilds,
} from "./builds";
import {
  NO_IDENTITY,
  cancelAutoComplete,
  completePullRequest,
  createPullRequest,
  publishPullRequest,
  restartMerge,
  retarget,
  pullRequestById,
  pullRequestThreads,
  projectPullRequests,
  pullRequestWorkItemIds,
  setAutoComplete,
} from "./pullRequests";

const OPTIONS = { mergeStrategy: "squash", deleteSourceBranch: true, transitionWorkItems: false };

describe("createPullRequest and publish (API-PR-1, API-PR-3)", () => {
  it("posts to the repository by id", async () => {
    const { gateway, calls } = makeGateway([{ status: 201, body: { pullRequestId: 7 } }]);
    const body = {
      sourceRefName: "refs/heads/a",
      targetRefName: "refs/heads/main",
      title: "t",
      isDraft: true,
      workItemRefs: [{ id: "12" }],
    };
    const pr = await createPullRequest(gateway, "o", "r1", body);
    expect(pr.pullRequestId).toBe(7);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests");
    expect(sentBody(calls[0]!.init)).toEqual(body);
  });
  it("publishes with isDraft false", async () => {
    const { gateway, calls } = makeGateway([{ body: { pullRequestId: 7, isDraft: false } }]);
    await publishPullRequest(gateway, "o", "r1", 7);
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7");
    expect(sentBody(calls[0]!.init)).toEqual({ isDraft: false });
  });
});

describe("pullRequestWorkItemIds (API-DEV-2)", () => {
  it("turns the string ids into numbers", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 2, value: [{ id: "81" }, { id: "12" }] } },
    ]);
    expect(await pullRequestWorkItemIds(gateway, "o", "r1", 7)).toEqual([81, 12]);
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7/workitems");
  });
});

describe("completePullRequest (API-PR-10)", () => {
  it("sends the commit the user saw and the options", async () => {
    const { gateway, calls } = makeGateway([
      { body: { pullRequestId: 7, status: "active", mergeStatus: "queued" } },
    ]);
    const r = await completePullRequest(gateway, "o", "r1", 7, "abc", OPTIONS);
    expect(r.stale).toBe(false);
    expect(sentBody(calls[0]!.init)).toEqual({
      status: "completed",
      lastMergeSourceCommit: { commitId: "abc" },
      completionOptions: OPTIONS,
    });
  });
  it("409 GitPullRequestStaleException is stale, not an error", async () => {
    const { gateway } = makeGateway([
      {
        status: 409,
        body: {
          message: "TF401192: The source branch has been modified since the last merge attempt.",
          typeKey: "GitPullRequestStaleException",
        },
      },
    ]);
    expect(await completePullRequest(gateway, "o", "r1", 7, "abc", OPTIONS)).toEqual({
      stale: true,
    });
  });
  it("any other refusal throws with the server's message", async () => {
    const { gateway } = makeGateway([
      {
        status: 403,
        body: {
          message:
            "Unable to complete the pull request. The chosen merge type is forbidden by policy.",
          typeKey: "GitPullRequestUpdateRejectedByPolicyException",
        },
      },
    ]);
    await expect(completePullRequest(gateway, "o", "r1", 7, "abc", OPTIONS)).rejects.toThrow(
      /forbidden by policy/,
    );
  });
});

describe("auto-complete (API-PR-6, API-PR-10)", () => {
  it("sets it for the user with the options", async () => {
    const { gateway, calls } = makeGateway([{ body: { pullRequestId: 7 } }]);
    await setAutoComplete(gateway, "o", "r1", 7, "me", OPTIONS);
    expect(sentBody(calls[0]!.init)).toEqual({
      autoCompleteSetBy: { id: "me" },
      completionOptions: OPTIONS,
    });
  });
  it("cancels with the empty identity (null does nothing)", async () => {
    const { gateway, calls } = makeGateway([{ body: { pullRequestId: 7 } }]);
    await cancelAutoComplete(gateway, "o", "r1", 7);
    expect(sentBody(calls[0]!.init)).toEqual({ autoCompleteSetBy: { id: NO_IDENTITY } });
  });
});

describe("restartMerge and retarget (API-PR-18, API-PR-11)", () => {
  it("restarts the merge with mergeStatus queued and nothing else", async () => {
    const { gateway, calls } = makeGateway([{ body: { pullRequestId: 7, mergeStatus: "queued" } }]);
    await restartMerge(gateway, "o", "r1", 7);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7");
    expect(sentBody(calls[0]!.init)).toEqual({ mergeStatus: "queued" });
  });
  it("retargets with the full ref name of a short branch name", async () => {
    const { gateway, calls } = makeGateway([{ body: { pullRequestId: 7 } }]);
    await retarget(gateway, "o", "r1", 7, "main");
    expect(calls[0]!.init.method).toBe("PATCH");
    expect(sentBody(calls[0]!.init)).toEqual({ targetRefName: "refs/heads/main" });
  });
  it("a refusal throws with the server's message", async () => {
    const { gateway } = makeGateway([{ status: 400, body: { message: "TF401179: exists" } }]);
    await expect(retarget(gateway, "o", "r1", 7, "main")).rejects.toThrow(/TF401179/);
  });
});

describe("builds (API-BLD-5, API-BLD-6)", () => {
  it("reads the timeline records of a project's build", async () => {
    const { gateway, calls } = makeGateway([{ body: { records: [{ id: "a" }] } }]);
    expect(await buildTimeline(gateway, "o", "My Project", 13)).toEqual([{ id: "a" }]);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/build/builds/13/timeline");
  });
  it("asks for a range of lines and gets them as a list (the gateway asks for JSON)", async () => {
    const { gateway, calls } = makeGateway([{ body: { count: 2, value: ["line 2", "line 3"] } }]);
    expect(await buildLogLines(gateway, "o", "p", 13, 6, 2, 3)).toBe("line 2\nline 3");
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/build/builds/13/logs/6");
    expect(calls[0]!.url.searchParams.get("startLine")).toBe("2");
    expect(calls[0]!.url.searchParams.get("endLine")).toBe("3");
  });
  it("reads the line count of one log", async () => {
    const { gateway } = makeGateway([
      {
        body: {
          count: 2,
          value: [
            { id: 1, lineCount: 34 },
            { id: 6, lineCount: 18 },
          ],
        },
      },
    ]);
    expect(await buildLogLineCount(gateway, "o", "p", 13, 6)).toBe(18);
  });
});

describe("prBuilds (API-BLD-2)", () => {
  it("asks for the builds of the PR's merge ref", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 1, value: [{ id: 9, reason: "pullRequest", result: "succeeded" }] } },
    ]);
    const out = await prBuilds(gateway, "o", "My Project", 4);
    expect(out).toEqual([{ id: 9, reason: "pullRequest", result: "succeeded" }]);
    expect(calls[0]!.init.method).toBe("GET");
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/build/builds");
    expect(calls[0]!.url.searchParams.get("branchName")).toBe("refs/pull/4/merge");
  });
});

describe("projectPrBuilds (API-BLD-8)", () => {
  it("lists the PR builds of the project queued since a moment, newest first", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 1, value: [{ id: 9, sourceBranch: "refs/pull/4/merge" }] } },
    ]);
    const out = await projectPrBuilds(gateway, "o", "My Project", "2026-11-01T00:00:00Z", 500);
    expect(out).toEqual([{ id: 9, sourceBranch: "refs/pull/4/merge" }]);
    const q = calls[0]!.url.searchParams;
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/build/builds");
    expect(q.get("reasonFilter")).toBe("pullRequest");
    expect(q.get("queryOrder")).toBe("queueTimeDescending");
    expect(q.get("minTime")).toBe("2026-11-01T00:00:00Z");
    expect(q.get("$top")).toBe("500");
    expect(q.has("branchName")).toBe(false);
  });
});

describe("projectPullRequests paging (API-PR-17)", () => {
  it("asks the next page with $skip, and none by default", async () => {
    const { gateway, calls } = makeGateway([{ body: { value: [] } }, { body: { value: [] } }]);
    await projectPullRequests(gateway, "o", "p", { status: "completed", top: 200 });
    await projectPullRequests(gateway, "o", "p", { status: "completed", top: 200, skip: 200 });
    expect(calls[0]!.url.searchParams.has("$skip")).toBe(false);
    expect(calls[1]!.url.searchParams.get("$skip")).toBe("200");
  });
});

describe("pullRequestById and pullRequestThreads (API-PR-9, API-PR-4)", () => {
  it("reads one PR by id at organization level", async () => {
    const { gateway, calls } = makeGateway([{ body: { pullRequestId: 4 } }]);
    expect(await pullRequestById(gateway, "o", 4)).toEqual({ pullRequestId: 4 });
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/pullrequests/4");
  });
  it("reads the threads of a PR", async () => {
    const { gateway, calls } = makeGateway([{ body: { count: 1, value: [{ id: 1 }] } }]);
    expect(await pullRequestThreads(gateway, "o", "r1", 4)).toEqual([{ id: 1 }]);
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/4/threads");
  });
});
