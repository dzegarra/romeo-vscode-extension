import { describe, expect, it } from "vitest";
import {
  candidates,
  effectivePeople,
  filterPeople,
  filterTeams,
  filterWords,
  membersToPeople,
  parsePeople,
  peopleWithoutKey,
  parseTeams,
  teamList,
  togglePerson,
  toggleTeam,
  type Person,
  type TeamChoice,
} from "./people";

const ann: Person = { id: "A", name: "Ann Lee", uniqueName: "ann@x.test" };
const bob: Person = { id: "B", name: "Bob Ray", uniqueName: "bob@x.test" };
const cy: Person = { id: "C", name: "Cy Young" };
const me = { id: "ME", uniqueName: "me@x.test" };
const alpha: TeamChoice = { id: "t1", name: "Alpha", projectId: "p1" };
const beta: TeamChoice = { id: "t2", name: "Beta", projectId: "p1" };

describe("parsePeople / parseTeams (FR-002, TEAM-1)", () => {
  it("keeps valid entries and ignores the rest", () => {
    expect(
      parsePeople([
        ann,
        { id: "", name: "No id" },
        { name: "No id either" },
        { id: "X" },
        { id: "Y", name: "  " },
        null,
        "text",
        7,
        { id: "Z", name: "Zed", uniqueName: 5, extra: true },
      ]),
    ).toEqual([ann, { id: "Z", name: "Zed" }]);
  });

  it("ignores a repeated id, keeping the first", () => {
    expect(parsePeople([ann, { id: "a", name: "Other" }, bob])).toEqual([ann, bob]);
  });

  it("is empty for anything that is not a list", () => {
    for (const v of [undefined, null, {}, "x", 3]) {
      expect(parsePeople(v)).toEqual([]);
      expect(parseTeams(v)).toEqual([]);
    }
  });

  it("reads teams the same way", () => {
    expect(
      parseTeams([alpha, { id: "t1", name: "Again" }, { name: "x" }, { id: "t3" }, beta]),
    ).toEqual([alpha, beta]);
  });
});

describe("toggle", () => {
  it("adds a person, then removes them by id", () => {
    const one = togglePerson([], ann);
    expect(one).toEqual([ann]);
    expect(togglePerson(one, { ...ann, id: "a" })).toEqual([]);
  });

  it("adds and removes a team", () => {
    const one = toggleTeam([], alpha);
    expect(toggleTeam(one, beta)).toEqual([alpha, beta]);
    expect(toggleTeam(one, alpha)).toEqual([]);
  });
});

describe("membersToPeople", () => {
  it("reads the identities and skips those without id or name", () => {
    expect(
      membersToPeople([
        {
          identity: {
            id: "A",
            displayName: "Ann Lee",
            uniqueName: "ann@x.test",
          },
        },
        { identity: { id: "", displayName: "x" } },
        { identity: { id: "Q", displayName: "" } },
        {} as never,
      ]),
    ).toEqual([ann]);
  });
});

describe("membersToPeople personKey (016 FR-003)", () => {
  it("takes the key from the identity, never from the name", () => {
    const out = membersToPeople([
      { identity: { id: "A", displayName: "Ana", descriptor: "aad.one" } },
      {
        identity: {
          id: "B",
          displayName: "Ana",
          _links: { avatar: { href: "https://x/_apis/GraphProfile/MemberAvatars/aad.two" } },
        },
      },
      { identity: { id: "C", displayName: "Aad.three" } },
    ]);
    expect(out.map((p) => p.personKey)).toEqual(["aad.one", "aad.two", undefined]);
    expect(out[2]).not.toHaveProperty("personKey");
  });
  it("the settings keep no key: a hand-picked person has none", () => {
    expect(parsePeople([{ id: "A", name: "Ana", personKey: "aad.one" }])[0]).toEqual({
      id: "A",
      name: "Ana",
    });
  });
});

describe("togglePerson keeps the setting's shape (016)", () => {
  it("never writes a personKey", () => {
    const out = togglePerson([], { ...ann, personKey: "aad.one" });
    expect(out).toEqual([ann]);
    expect(out[0]).not.toHaveProperty("personKey");
  });
});

describe("hand-picked people and keys (016, T015)", () => {
  const keyed: Person = {
    id: "A",
    name: "Ann Lee",
    uniqueName: "ann@x.test",
    personKey: "aad.ann",
  };
  it("take the key of the same identity in a members read, else none", () => {
    const members = new Map([["t1", [keyed, bob]]]);
    const out = effectivePeople({ user: me, people: [ann, cy], teams: [], members });
    expect(out.map((e) => [e.person.id, e.person.personKey])).toEqual([
      ["A", "aad.ann"],
      ["C", undefined],
    ]);
    expect(out[1]!.person).not.toHaveProperty("personKey");
  });
  it("peopleWithoutKey lists whom a descriptor read may serve", () => {
    const members = new Map([["t1", [keyed]]]);
    expect(peopleWithoutKey([ann, cy], members).map((p) => p.id)).toEqual(["C"]);
  });
});

describe("effectivePeople (US1)", () => {
  const members = new Map([
    ["t1", [ann, bob, { id: "ME", name: "Me", uniqueName: "me@x.test" }]],
    ["t2", [bob, cy]],
  ]);

  it("is hand-picked people plus the members of the ticked teams, by name", () => {
    expect(
      effectivePeople({ user: me, people: [cy], teams: [alpha], members }).map((e) => e.person.id),
    ).toEqual(["A", "B", "C"]);
  });

  it("never lists the user, by id or by sign-in name", () => {
    const hand = { id: "other", name: "Me again", uniqueName: "ME@x.test" };
    const out = effectivePeople({
      user: me,
      people: [hand],
      teams: [alpha],
      members,
    });
    expect(out.map((e) => e.person.id)).toEqual(["A", "B"]);
  });

  it("lists a person both picked and in a ticked team once, locked via the team", () => {
    const out = effectivePeople({
      user: me,
      people: [ann, cy],
      teams: [alpha],
      members,
    });
    expect(out).toEqual([
      { person: ann, via: "Alpha" },
      { person: bob, via: "Alpha" },
      { person: cy },
    ]);
  });

  it("names the first ticked team that has the person", () => {
    const out = effectivePeople({
      user: me,
      people: [],
      teams: [alpha, beta],
      members,
    });
    expect(out.find((e) => e.person.id === "B")?.via).toBe("Alpha");
  });

  it("keeps hand-picked people when a team's members are unknown", () => {
    const out = effectivePeople({
      user: me,
      people: [cy],
      teams: [alpha],
      members: new Map(),
    });
    expect(out).toEqual([{ person: cy }]);
  });

  it("is empty when nobody is chosen", () => {
    expect(effectivePeople({ user: me, people: [], teams: [], members })).toEqual([]);
  });
});

describe("teamList / candidates (US1)", () => {
  const members = new Map([
    ["t1", [ann, bob]],
    ["t2", [bob, cy, { id: "ME", name: "Me" }]],
  ]);

  it("lists the ticked teams first, then the others, each by name; a ticked team not offered stays", () => {
    const gone: TeamChoice = { id: "t9", name: "Aardvark", projectId: "p2" };
    expect(teamList({ available: [beta, alpha], ticked: [gone, beta] })).toEqual([
      { team: gone, ticked: true },
      { team: beta, ticked: true },
      { team: alpha, ticked: false },
    ]);
  });

  it("lists the chosen first, then the members of the user's teams, never the user", () => {
    const out = candidates({
      user: me,
      people: [cy],
      teams: [alpha],
      available: [alpha, beta],
      members,
    });
    expect(out.map((c) => [c.person.id, c.chosen, c.via])).toEqual([
      ["A", true, "Alpha"],
      ["B", true, "Alpha"],
      ["C", true, undefined],
    ]);
  });

  it("offers the members of an unticked team as unchosen", () => {
    const out = candidates({
      user: me,
      people: [],
      teams: [],
      available: [alpha, beta],
      members,
    });
    expect(out.map((c) => [c.person.id, c.chosen])).toEqual([
      ["A", false],
      ["B", false],
      ["C", false],
    ]);
  });

  it("keeps a chosen person who is in no available team", () => {
    const out = candidates({
      user: me,
      people: [cy],
      teams: [],
      available: [alpha],
      members,
    });
    expect(out.map((c) => c.person.id)).toEqual(["C", "A", "B"]);
  });
});

describe("filterPeople", () => {
  const list = [{ person: ann }, { person: bob }, { person: cy }];

  it("needs every typed word in the name or sign-in name", () => {
    expect(filterPeople(list, "ann")).toEqual([list[0]]);
    expect(filterPeople(list, "lee ann")).toEqual([list[0]]);
    expect(filterPeople(list, "bob x.test")).toEqual([list[1]]);
    expect(filterPeople(list, "ann bob")).toEqual([]);
  });

  it("ignores case and surrounding blanks, and keeps all for an empty filter", () => {
    expect(filterPeople(list, "  RAY ")).toEqual([list[1]]);
    expect(filterPeople(list, "   ")).toEqual(list);
    expect(filterPeople(list, "")).toEqual(list);
  });
});

describe("filterTeams, filterWords", () => {
  const teams = [alpha, beta];

  it("needs every typed word in the team name; empty keeps all", () => {
    expect(filterTeams(teams, "alp")).toEqual([alpha]);
    expect(filterTeams(teams, "a b")).toEqual([beta]);
    expect(filterTeams(teams, "alp bet")).toEqual([]);
    expect(filterTeams(teams, " ")).toEqual(teams);
  });

  it("gives the words in lower case", () => {
    expect(filterWords("  Lee  ANN ")).toEqual(["lee", "ann"]);
  });
});
