import { describe, expect, it } from "vitest";
import { attemptKey, type AttemptInput } from "./attempt";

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
