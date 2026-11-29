import { describe, expect, it } from "vitest";
import type { Person, TeamChoice } from "../team/people";
import { buildPicker, type PickerInput, type ReadState } from "./peoplePicker";

const web: TeamChoice = { id: "t1", name: "Web team", projectId: "p" };
const api: TeamChoice = { id: "t2", name: "API team", projectId: "p" };
const me: Person = { id: "me", name: "You", uniqueName: "you@x.test" };
const ana: Person = { id: "a", name: "Ana", uniqueName: "ana@x.test" };
const bo: Person = { id: "b", name: "Bo" };
const cy: Person = { id: "c", name: "Cy" };

function input(over: Partial<PickerInput> = {}): PickerInput {
  const states = new Map<string, ReadState>([
    ["t1", "ready"],
    ["t2", "ready"],
  ]);
  return {
    user: { id: "me" },
    people: [],
    teams: [],
    available: [web, api],
    members: new Map([
      ["t1", [me, ana, bo]],
      ["t2", [cy]],
    ]),
    memberState: (id) => states.get(id),
    offered: "ready",
    ...over,
  };
}

describe("buildPicker personKey (016)", () => {
  it("carries the key of a member read, and none otherwise", () => {
    const keyed: Person = { id: "k", name: "Ana", personKey: "aad.one" };
    const p = buildPicker(
      input({
        members: new Map([
          ["t1", [keyed, bo]],
          ["t2", []],
        ]),
      }),
    ).people;
    expect(p.find((x) => x.id === "k")?.personKey).toBe("aad.one");
    expect(p.find((x) => x.id === "b")).not.toHaveProperty("personKey");
  });
});

describe("buildPicker (015 US1)", () => {
  it("lists the teams, ticked first, with their member counts, and the candidates, never the user", () => {
    const p = buildPicker(input({ teams: [api] }));
    expect(p.teams.map((t) => [t.name, t.ticked, t.members])).toEqual([
      ["API team", true, 1],
      ["Web team", false, 3],
    ]);
    expect(p.people.map((x) => [x.name, x.chosen, x.via])).toEqual([
      ["Cy", true, "API team"],
      ["Ana", false, undefined],
      ["Bo", false, undefined],
    ]);
    expect(p.people.some((x) => x.id === "me")).toBe(false);
    expect(p.count).toBe(1);
    expect(p.state).toBeUndefined();
  });

  it("a person picked and in a ticked team is once, ticked, locked via the team; the count is the people shown", () => {
    const p = buildPicker(input({ teams: [web], people: [ana, cy] }));
    expect(p.people.filter((x) => x.id === "a")).toEqual([
      { id: "a", name: "Ana", uniqueName: "ana@x.test", chosen: true, via: "Web team" },
    ]);
    expect(p.people.find((x) => x.id === "c")).toEqual({ id: "c", name: "Cy", chosen: true });
    expect(p.count).toBe(3);
  });

  it("is loading while a team's members are being read, or were not asked yet", () => {
    expect(
      buildPicker(input({ memberState: (id) => (id === "t1" ? "loading" : "ready") })).state,
    ).toBe("loading");
    expect(buildPicker(input({ memberState: () => undefined })).state).toBe("loading");
    expect(buildPicker(input({ offered: "loading" })).state).toBe("loading");
  });

  it("is failed when the teams or every team could not be read, and keeps the chosen people", () => {
    const failed = buildPicker(
      input({ people: [ana], memberState: () => "failed", members: new Map() }),
    );
    expect(failed.state).toBe("failed");
    expect(failed.people.map((x) => x.name)).toEqual(["Ana"]);
    expect(buildPicker(input({ offered: "failed", available: [] })).state).toBe("failed");
  });

  it("one unreadable team among readable ones is not a failure of the picker", () => {
    const p = buildPicker(input({ memberState: (id) => (id === "t1" ? "failed" : "ready") }));
    expect(p.state).toBeUndefined();
    expect(p.teams.find((t) => t.id === "t1")?.state).toBe("failed");
  });

  it("keeps a ticked team that is no longer offered", () => {
    const p = buildPicker(input({ available: [api], teams: [web] }));
    expect(p.teams.map((t) => t.name)).toEqual(["Web team", "API team"]);
  });

  it("a team without a project reads no members", () => {
    const p = buildPicker(input({ available: [{ id: "t9", name: "Odd", projectId: "" }] }));
    expect(p.teams[0]?.state).toBe("failed");
  });
});
