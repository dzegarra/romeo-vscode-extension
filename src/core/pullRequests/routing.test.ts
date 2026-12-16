import { describe, expect, it } from "vitest";
import { DEFAULT_ROUTES, ROUTED_KINDS, routeOf, routePr } from "./routing";

describe("routeOf (FR-009)", () => {
  it("has a default for every kind", () => {
    for (const k of ROUTED_KINDS) expect(DEFAULT_ROUTES[k]).toBeDefined();
  });

  it("takes the defaults of the spec", () => {
    expect(routeOf("newComments", undefined)).toBe("badge");
    expect(routeOf("replied", {})).toBe("badge");
    expect(routeOf("waitingForFeedback", {})).toBe("badge");
    expect(routeOf("readyToMerge", {})).toBe("both");
    expect(routeOf("overdue", {})).toBe("both");
    expect(routeOf("merged", {})).toBe("notification");
    expect(routeOf("digest", {})).toBe("notification");
  });

  it("takes the set route, `none` included", () => {
    expect(routeOf("newComments", { newComments: "both" })).toBe("both");
    expect(routeOf("newComments", { newComments: "none" })).toBe("none");
  });

  it("states only take badge or none", () => {
    expect(routeOf("needsMe", { needsMe: "notification" })).toBe("badge");
    expect(routeOf("toReview", { toReview: "none" })).toBe("none");
  });

  it("merged and digest only take notification or none", () => {
    expect(routeOf("merged", { merged: "badge" })).toBe("notification");
    expect(routeOf("digest", { digest: "both" })).toBe("notification");
    expect(routeOf("merged", { merged: "none" })).toBe("none");
  });

  it("an unknown or malformed value takes the default", () => {
    expect(routeOf("vote", { vote: "loud" })).toBe("badge");
    expect(routeOf("vote", { vote: 3 })).toBe("badge");
    expect(routeOf("vote", { other: "none" })).toBe("badge");
  });
});

describe("routePr", () => {
  const items = [
    { kind: "newComments" as const },
    { kind: "readyToMerge" as const },
    { kind: "merged" as const },
    { kind: "waitingForFeedback" as const },
  ];

  it("splits a PR's items into the notification and badge lists", () => {
    const r = routePr(items, {});
    expect(r.notification.map((i) => i.kind)).toEqual(["readyToMerge", "merged"]);
    expect(r.badge.map((i) => i.kind)).toEqual([
      "newComments",
      "readyToMerge",
      "waitingForFeedback",
    ]);
  });

  it("`none` leaves both lists", () => {
    const r = routePr(items, { newComments: "none", readyToMerge: "none" });
    expect(r.badge.map((i) => i.kind)).toEqual(["waitingForFeedback"]);
    expect(r.notification.map((i) => i.kind)).toEqual(["merged"]);
  });
});
