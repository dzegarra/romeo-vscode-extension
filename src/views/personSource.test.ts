import { describe, expect, it, vi } from "vitest";
import type { WorkItemCard } from "../core/myWork/model";
import type { PullRequestFact } from "../core/sidebar/inputs";
import { NO_DAYS_OFF, type DaysOff } from "../core/team/daysOff";
import { personSource, type PersonSourceDeps } from "./personSource";

const card = (id: number, assignee: WorkItemCard["assignee"]): WorkItemCard =>
  ({ id, assignee, rows: [] }) as unknown as WorkItemCard;
const pr = (o: Partial<PullRequestFact>): PullRequestFact => o as PullRequestFact;

function deps(over: Partial<PersonSourceDeps> = {}): PersonSourceDeps {
  return {
    cards: () => [],
    pullRequests: () => [],
    teams: () => [],
    members: () => new Map(),
    daysOff: () => undefined,
    ...over,
  };
}

describe("personSource (018 FR-011)", () => {
  it("finds the sign-in name in assignees, PR authors and reviewers, by key then by name", () => {
    const s = personSource(
      deps({
        cards: () => [
          card(1, {
            id: "i2",
            displayName: "User 2",
            uniqueName: "user2@example.org",
            personKey: "aad.u2",
          }),
        ],
        pullRequests: () => [
          pr({ author: "User 3", personKey: "aad.u3", authorUniqueName: "user3@example.org" }),
          pr({
            reviewers: [
              {
                id: "i4",
                displayName: "User 4",
                uniqueName: "user4@example.org",
                vote: 0,
                isRequired: false,
              },
            ],
          }),
        ],
      }),
    );
    expect(s.uniqueName("aad.u2", "x")).toBe("user2@example.org");
    expect(s.uniqueName("zz", "user 3")).toBe("user3@example.org");
    expect(s.uniqueName("zz", "User 4")).toBe("user4@example.org");
    expect(s.uniqueName("zz", "User 9")).toBeUndefined();
  });

  it("gives the teams only once members were read", () => {
    const teams = [
      { id: "t1", name: "Checkout", projectId: "p" },
      { id: "t2", name: "Payments", projectId: "p" },
    ];
    const none = personSource(deps({ teams: () => teams }));
    expect(none.teams("aad.u2", "User 2")).toBeUndefined();
    const s = personSource(
      deps({
        teams: () => teams,
        members: () =>
          new Map([
            ["t1", [{ id: "i2", name: "User 2", personKey: "aad.u2" }]],
            ["t2", [{ id: "i5", name: "User 5" }]],
          ]),
      }),
    );
    expect(s.teams("aad.u2", "User 2")).toEqual(["Checkout"]);
    expect(s.teams("aad.u5", "User 5")).toEqual(["Payments"]);
    expect(s.teams("aad.u9", "User 9")).toEqual([]);
  });

  it("gives the days off only when held, matched by id", () => {
    expect(personSource(deps()).daysOff("k", "User 2")).toBeUndefined();
    const held: DaysOff = {
      ...NO_DAYS_OFF,
      byPerson: new Map([["i2", ["2026-11-12"]]]),
    };
    const s = personSource(
      deps({
        daysOff: () => held,
        cards: () => [card(1, { id: "i2", displayName: "User 2" })],
      }),
    );
    expect(s.daysOff("k", "User 2")).toEqual(["2026-11-12"]);
    expect(s.daysOff("k", "User 7")).toEqual([]);
  });

  it("only calls the memory getters", () => {
    const d = deps({ daysOff: vi.fn(() => undefined) });
    personSource(d).teams("k", "n");
    personSource(d).daysOff("k", "n");
    expect(d.daysOff).toHaveBeenCalledTimes(1);
  });
});
