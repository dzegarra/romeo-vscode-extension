import { describe, expect, it } from "vitest";
import { attemptKey, listFingerprint, type AttemptInput } from "./attempt";

const base: AttemptInput = {
  userRevision: 4,
  people: [{ id: "A", name: "Ann" }],
  teams: [{ id: "t1", name: "Alpha", projectId: "p" }],
  iterations: ["i2", "i1"],
  refresh: 0,
};

describe("attemptKey (FR-007)", () => {
  it("is the same for the same inputs, whatever the order of the lists", () => {
    expect(attemptKey({ ...base, iterations: ["i1", "i2"] })).toBe(attemptKey(base));
    expect(
      attemptKey({
        ...base,
        people: [
          { id: "B", name: "Bob" },
          { id: "A", name: "Ann" },
        ],
      }),
    ).toBe(
      attemptKey({
        ...base,
        people: [
          { id: "A", name: "Ann" },
          { id: "B", name: "Bob" },
        ],
      }),
    );
  });

  it("changes with the user's data, the people, the teams, the iterations or a refresh", () => {
    const k = attemptKey(base);
    const others = [
      attemptKey({ ...base, userRevision: 5 }),
      attemptKey({ ...base, people: [] }),
      attemptKey({
        ...base,
        people: [{ id: "A", name: "Ann", uniqueName: "a@x.test" }],
      }),
      attemptKey({ ...base, teams: [] }),
      attemptKey({ ...base, iterations: ["i1"] }),
      attemptKey({ ...base, refresh: 1 }),
    ];
    for (const o of others) expect(o).not.toBe(k);
    expect(new Set(others).size).toBe(others.length);
  });
});

describe("listFingerprint (FR-007: never on a timer)", () => {
  it("is the same for the same cards, in any order, and ignores everything but ids and revisions", () => {
    const a = [{ id: 1, rev: 2 }, { id: 2 }];
    expect(listFingerprint([...a].reverse())).toBe(listFingerprint(a));
    expect(
      listFingerprint([{ id: 1, rev: 2, title: "x" } as { id: number; rev: number }, { id: 2 }]),
    ).toBe(listFingerprint(a));
  });

  it("changes when a card is added, removed or has a new revision", () => {
    const a = [{ id: 1, rev: 2 }];
    const k = listFingerprint(a);
    expect(listFingerprint([...a, { id: 3 }])).not.toBe(k);
    expect(listFingerprint([])).not.toBe(k);
    expect(listFingerprint([{ id: 1, rev: 3 }])).not.toBe(k);
  });
});
