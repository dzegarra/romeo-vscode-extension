import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import { addComment, pullRequestIterations, setVote } from "./pullRequests";

describe("setVote (API-PR-12)", () => {
  it("PUTs my vote on my reviewer entry, with the role as read", async () => {
    const { gateway, calls } = makeGateway([{ body: { vote: -5, isRequired: true } }]);
    const out = await setVote(gateway, "o", "r1", 7, "me-id", -5, true);
    expect(out.vote).toBe(-5);
    expect(calls[0]!.init.method).toBe("PUT");
    expect(calls[0]!.url.pathname).toBe(
      "/o/_apis/git/repositories/r1/pullrequests/7/reviewers/me-id",
    );
    expect(sentBody(calls[0]!.init)).toEqual({ vote: -5, isRequired: true });
  });

  it("without a role (not a reviewer yet): the vote alone; a reset is 0", async () => {
    const { gateway, calls } = makeGateway([{ body: { vote: 0 } }]);
    await setVote(gateway, "o", "r1", 7, "me-id", 0);
    expect(sentBody(calls[0]!.init)).toEqual({ vote: 0 });
  });
});

describe("addComment (API-PR-14)", () => {
  it("opens an active text thread with no file context", async () => {
    const { gateway, calls } = makeGateway([{ body: { id: 141, status: "active" } }]);
    await addComment(gateway, "o", "r1", 7, "Looks fine.");
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7/threads");
    expect(sentBody(calls[0]!.init)).toEqual({
      comments: [{ parentCommentId: 0, content: "Looks fine.", commentType: 1 }],
      status: 1,
    });
  });
});

describe("pullRequestIterations (API-PR-13)", () => {
  it("returns the list", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: { count: 1, value: [{ id: 1, createdDate: "2026-11-16T02:49:13Z", reason: "push" }] },
      },
    ]);
    const out = await pullRequestIterations(gateway, "o", "r1", 7);
    expect(out[0]!.reason).toBe("push");
    expect(calls[0]!.url.pathname).toBe("/o/_apis/git/repositories/r1/pullrequests/7/iterations");
  });
});
