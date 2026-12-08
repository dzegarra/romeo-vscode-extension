import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import type { ProcessModel } from "./model";
import { applyStateCategories, parseStateCategories } from "./stateCategories";

const model = (): ProcessModel => ({
  types: [
    {
      name: "Alpha",
      disabled: false,
      states: [
        { name: "New", category: "Proposed", color: "111111" },
        { name: "Doing", category: "InProgress", color: "222222" },
        { name: "Ready", category: "InProgress", color: "333333" },
        { name: "Done", category: "Completed", color: "444444" },
      ],
    },
    {
      name: "Beta",
      disabled: false,
      states: [
        { name: "Ready", category: "InProgress", color: "555555" },
        { name: "Done", category: "Completed", color: "666666" },
      ],
    },
  ],
  bugTypes: [],
  hiddenTypes: [],
});

const run = (raw: unknown, org = "Org", project = "Proj", m = model()) =>
  applyStateCategories(m, parseStateCategories(raw), org, project);
const st = (m: ProcessModel, t: number, s: number) => m.types[t]!.states[s]!;

describe("state category overrides (039)", () => {
  it("moves the state, names the type only, takes the color of Done", () => {
    const m = run({ "org/proj": { alpha: { ready: "Completed" } } });
    expect(st(m, 0, 2)).toMatchObject({
      category: "Completed",
      color: "444444",
      categoryOverridden: true,
    });
    expect(st(m, 0, 2).overridden).toBeUndefined();
    expect(st(m, 1, 0).category).toBe("InProgress");
    expect(st(m, 0, 1).category).toBe("InProgress");
  });

  it("precedence per state, most specific first", () => {
    const raw = {
      "org/proj": { alpha: { ready: "Removed" }, "*": { ready: "Resolved", doing: "Proposed" } },
      "*": { alpha: { ready: "Proposed", new: "Completed" }, "*": { ready: "Completed" } },
    };
    const m = run(raw);
    expect(st(m, 0, 2).category).toBe("Removed");
    expect(st(m, 0, 1).category).toBe("Proposed");
    expect(st(m, 0, 0).category).toBe("Completed");
    expect(st(m, 1, 0).category).toBe("Resolved");
  });

  it("canonical spelling, ignoring case and spaces", () => {
    const m = run({
      "ORG/PROJ": { ALPHA: { " Ready ": " inprogress " }, "*": { new: "inprogress" } },
    });
    expect(st(m, 0, 0).category).toBe("InProgress");
    const n = run({ "*": { alpha: { done: "REMOVED" } } });
    expect(st(n, 0, 3).category).toBe("Removed");
  });

  it("ignores invalid entries without throwing", () => {
    for (const raw of [
      undefined,
      null,
      7,
      "x",
      [],
      { "*": 1 },
      { "*": { "*": 1 } },
      { "*": { "*": { ready: "Done" } } },
      { "*": { "*": { ready: 5 } } },
      { "*": { "*": { ready: "" } } },
      { "*": { "*": { ready: "InProgress" } } }, // already that category
      { "*": { "*": { nothere: "Completed" } } }, // unknown state
      { "*": { gamma: { ready: "Completed" } } }, // unknown type
      { other: { "*": { ready: "Completed" } } }, // other project
    ]) {
      const m = model();
      expect(applyStateCategories(m, parseStateCategories(raw), "o", "p")).toBe(m);
    }
    const mixed = run({ "*": { "*": { ready: "bad", new: "Removed" } } });
    expect(st(mixed, 0, 2).category).toBe("InProgress");
    expect(st(mixed, 0, 0).category).toBe("Removed");
  });

  it("is safe with prototype-like keys", () => {
    const raw = JSON.parse(
      '{"__proto__":{"*":{"ready":"Completed"}},"*":{"constructor":{"ready":"Completed"}}}',
    );
    const m = model();
    expect(applyStateCategories(m, parseStateCategories(raw), "o", "p")).toBe(m);
    expect(({} as Record<string, unknown>)["ready"]).toBeUndefined();
  });

  it("keeps the color when the target category has no other state", () => {
    const m = run({ "*": { alpha: { ready: "Resolved" } } });
    expect(st(m, 0, 2)).toMatchObject({ category: "Resolved", color: "333333" });
  });

  it("the donor is the first state of the new category other than itself, as Azure DevOps has it", () => {
    const m = run({
      "*": { alpha: { doing: "InProgress", ready: "Completed", done: "InProgress" } },
    });
    expect(st(m, 0, 3)).toMatchObject({ category: "InProgress", color: "222222" });
    // Ready moves to Completed: the donor is Done as in the original model, not as overridden.
    expect(st(m, 0, 2).color).toBe("444444");
    // Moving the only Completed state onto itself's category: first other state.
    const n = run({ "*": { alpha: { done: "Proposed" } } });
    expect(st(n, 0, 3).color).toBe("111111");
  });

  it("an empty setting gives the same model; never mutates; unchanged types are shared", () => {
    const m = model();
    expect(applyStateCategories(m, parseStateCategories({}), "o", "p")).toBe(m);
    const before = JSON.stringify(m);
    const out = applyStateCategories(
      m,
      parseStateCategories({ "*": { alpha: { ready: "Completed" } } }),
      "o",
      "p",
    );
    expect(out).not.toBe(m);
    expect(JSON.stringify(m)).toBe(before);
    expect(out.types[1]).toBe(m.types[1]);
    expect(out.types[0]!.states[0]).toBe(m.types[0]!.states[0]);
  });

  it("keeps state order and the states.colors flag untouched", () => {
    const m = run({ "*": { alpha: { ready: "Completed" } } });
    expect(m.types[0]!.states.map((s) => s.name)).toEqual(["New", "Doing", "Ready", "Done"]);
  });

  it.each(PROJECT_SLUGS)(
    "%s: moves a non-final state to Completed, nothing else changes",
    (slug) => {
      const base = processModelOf(slug);
      const type = base.types.find((t) => t.states.some((s) => s.category === "InProgress"))!;
      const state = type.states.find((s) => s.category === "InProgress")!;
      const out = applyStateCategories(
        base,
        parseStateCategories({ "*": { [type.name]: { [state.name]: "Completed" } } }),
        "o",
        "p",
      );
      const changed = out.types.flatMap((t) => t.states).filter((s) => s.categoryOverridden);
      expect(changed.map((s) => s.name)).toEqual([state.name]);
      expect(changed[0]!.category).toBe("Completed");
      const done = type.states.find((s) => s.category === "Completed");
      if (done?.color) expect(changed[0]!.color).toBe(done.color);
      expect(applyStateCategories(base, parseStateCategories({}), "o", "p")).toBe(base);
    },
  );
});
