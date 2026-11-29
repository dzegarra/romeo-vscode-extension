import { describe, expect, it } from "vitest";
import type { ProcessModel } from "./model";
import { applyStateColors, parseStateColors } from "./stateColors";

const model = (): ProcessModel => ({
  types: [
    {
      name: "Alpha",
      disabled: false,
      states: [
        { name: "One", category: "Proposed", color: "111111" },
        { name: "Two", category: "InProgress", color: "222222" },
      ],
    },
    {
      name: "Beta",
      disabled: false,
      states: [{ name: "One", category: "Proposed", color: "333333" }],
    },
  ],
  bugTypes: [],
  hiddenTypes: [],
});

const run = (raw: unknown, org = "Org", project = "Proj", m = model()) =>
  applyStateColors(m, parseStateColors(raw), org, project);
const color = (m: ProcessModel, t: number, s: number) => m.types[t]!.states[s]!;

describe("state color overrides", () => {
  it("precedence per state, most specific first", () => {
    const raw = {
      "org/proj": { alpha: { one: "#000001" }, "*": { one: "#000002", two: "#000003" } },
      "*": { alpha: { one: "#000004", two: "#000005" }, "*": { one: "#000006", two: "#000007" } },
    };
    const m = run(raw);
    expect(color(m, 0, 0)).toMatchObject({ color: "#000001", overridden: true });
    expect(color(m, 0, 1).color).toBe("#000003");
    expect(color(m, 1, 0).color).toBe("#000002");
    const noProj = run({ ...raw, "org/proj": undefined });
    expect(color(noProj, 0, 0).color).toBe("#000004");
    expect(color(noProj, 1, 0).color).toBe("#000006");
    const star = run({ "*": { "*": { one: "#000006" } } });
    expect(color(star, 1, 0).color).toBe("#000006");
    expect(color(star, 0, 1).color).toBe("222222");
    expect(color(star, 0, 1).overridden).toBeUndefined();
  });

  it("is resolved per state: a state without a level falls to the next", () => {
    const m = run({ "org/proj": { alpha: { one: "#aaaaaa" } }, "*": { "*": { two: "#bbbbbb" } } });
    expect(color(m, 0, 0).color).toBe("#aaaaaa");
    expect(color(m, 0, 1).color).toBe("#bbbbbb");
  });

  it("ignores case in names and in the color", () => {
    const m = run({ "ORG/PROJ": { ALPHA: { ONE: "#ABCDEF" } } }, "org", "proj");
    expect(color(m, 0, 0).color).toBe("#abcdef");
  });

  it("ignores invalid entries without throwing", () => {
    for (const raw of [
      undefined,
      null,
      7,
      "x",
      [],
      { "*": 1 },
      { "*": [] },
      { "*": { "*": 1 } },
      { "*": { "*": { one: "red" } } },
      { "*": { "*": { one: "#fff" } } },
      { "*": { "*": { one: "#12345g" } } },
      { "*": { "*": { one: "abcdef" } } },
      { "*": { "*": { one: 5 } } },
    ]) {
      const m = model();
      expect(applyStateColors(m, parseStateColors(raw), "o", "p")).toBe(m);
    }
    const mixed = run({ "*": { "*": { one: "bad", two: "#010203" } }, junk: 3 });
    expect(color(mixed, 0, 0).color).toBe("111111");
    expect(color(mixed, 0, 1).color).toBe("#010203");
  });

  it("is safe with prototype-like keys", () => {
    const raw = JSON.parse(
      '{"__proto__":{"*":{"one":"#111111"}},"*":{"constructor":{"one":"#222222"},"__proto__":{"one":"#333333"}}}',
    );
    const m = run(raw);
    expect(({} as Record<string, unknown>)["one"]).toBeUndefined();
    expect(color(m, 0, 0).color).toBe("111111");
    const m2 = run({ "*": { toString: { one: "#222222" } } });
    expect(color(m2, 0, 0).color).toBe("111111");
  });

  it("returns the same reference when nothing matches, and never mutates the input", () => {
    const m = model();
    expect(applyStateColors(m, parseStateColors({}), "o", "p")).toBe(m);
    expect(
      applyStateColors(m, parseStateColors({ other: { "*": { one: "#111111" } } }), "o", "p"),
    ).toBe(m);
    const before = JSON.stringify(m);
    const out = applyStateColors(
      m,
      parseStateColors({ "*": { alpha: { one: "#111111" } } }),
      "o",
      "p",
    );
    expect(out).not.toBe(m);
    expect(JSON.stringify(m)).toBe(before);
    expect(out.types[1]).toBe(m.types[1]);
  });

  it("the same state name in two types and two projects", () => {
    const raw = { "o/a": { alpha: { one: "#0000aa" } }, "o/b": { beta: { one: "#0000bb" } } };
    const a = run(raw, "o", "a");
    expect(color(a, 0, 0).color).toBe("#0000aa");
    expect(color(a, 1, 0).color).toBe("333333");
    const b = run(raw, "o", "b");
    expect(color(b, 0, 0).color).toBe("111111");
    expect(color(b, 1, 0).color).toBe("#0000bb");
  });
});
