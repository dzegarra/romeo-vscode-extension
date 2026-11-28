import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { projectAnswer } from "../../../test/fixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { STATE_CATEGORIES } from "../process/model";

// SC-004 / constitution I: nothing in core/timeline names a state or a type of one process.
// The names come from the fixtures of the four processes, so the list stays right by itself.

const dir = dirname(fileURLToPath(import.meta.url));
const PROCESSES = ["basic", "agile", "scrum", "cmmi"] as const;

const forbidden = (): Set<string> => {
  const names = new Set<string>(["PBI", "BUG", "Task"]);
  for (const slug of PROCESSES) {
    for (const type of processModelOf(slug).types) {
      names.add(type.name);
      for (const state of type.states) names.add(state.name);
    }
  }
  // Category names are the vocabulary of the code, not a process's names.
  for (const category of STATE_CATEGORIES) names.delete(category);
  return names;
};

/** The text of every string literal of a source file (comments are not scanned). */
const literals = (source: string): string[] =>
  [...source.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => (m[2] ?? "").trim());

describe("core/timeline names no process", () => {
  it("the fixtures give names to look for", () => {
    const names = forbidden();
    expect(names.size).toBeGreaterThan(10);
    expect(projectAnswer("agile", "workitems.json")).toBeTruthy();
  });

  it("no source or test file has a string literal that is a state or type name", () => {
    const names = forbidden();
    const files = readdirSync(dir).filter(
      (f) => /\.tsx?$/.test(f) && f !== "noProcessNames.test.ts",
    );
    expect(files.length).toBeGreaterThan(3);
    const found = files.flatMap((file) =>
      literals(readFileSync(join(dir, file), "utf8"))
        .filter((text) => names.has(text))
        .map((text) => `${file}: "${text}"`),
    );
    expect(found).toEqual([]);
  });
});
