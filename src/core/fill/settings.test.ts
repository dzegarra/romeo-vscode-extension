import { describe, expect, it } from "vitest";
import { parseFillEntries } from "./settings";

describe("parseFillEntries", () => {
  it("is empty for nothing or a non-list", () => {
    expect(parseFillEntries(undefined)).toEqual({ entries: [], problems: [] });
    expect(parseFillEntries({}).problems).toHaveLength(1);
  });

  it("applies defaults", () => {
    const { entries, problems } = parseFillEntries([
      { field: "F", source: { package: { feed: "f", name: "n" } } },
    ]);
    expect(problems).toEqual([]);
    expect(entries[0]).toEqual({
      field: "F",
      types: [],
      states: [],
      source: { kind: "package", feed: "f", name: "n" },
      suffix: "",
      clearWhenReopened: false,
    });
  });

  it("reads each source", () => {
    const { entries } = parseFillEntries([
      {
        field: "a",
        source: { pipeline: 12, branch: "main" },
        suffix: "+",
        clearWhenReopened: true,
      },
      { field: "b", source: { pipeline: "CI" } },
      { field: "c", source: { command: "./v.sh {id}", cwd: "x" } },
      {
        field: "d",
        source: { vscodeCommand: "ext.cmd", args: ["{id}"] },
        types: ["Bug"],
        states: ["Done"],
      },
    ]);
    expect(entries.map((e) => e.source)).toEqual([
      { kind: "pipeline", pipeline: 12, branch: "main" },
      { kind: "pipeline", pipeline: "CI" },
      { kind: "command", command: "./v.sh {id}", cwd: "x" },
      { kind: "vscodeCommand", id: "ext.cmd", args: ["{id}"] },
    ]);
    expect(entries[0]).toMatchObject({ suffix: "+", clearWhenReopened: true });
    expect(entries[3]).toMatchObject({ types: ["Bug"], states: ["Done"] });
  });

  it("ignores bad entries and reports them", () => {
    const { entries, problems } = parseFillEntries([
      null,
      { source: { command: "x" } },
      { field: "F" },
      { field: "F", source: { package: { feed: "f" } } },
      { field: "F", source: { command: "  " } },
      { field: "ok", source: { command: "x" } },
    ]);
    expect(entries.map((e) => e.field)).toEqual(["ok"]);
    expect(problems).toHaveLength(5);
  });
});
