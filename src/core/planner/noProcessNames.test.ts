import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { projectAnswer } from "../../../test/fixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { STATE_CATEGORIES } from "../process/model";

// SC-005 / constitution I: nothing in core/planner names a work item type, a state or a process field of one process.
// The names come from the fixtures of the four processes, so the list stays right by itself.

const dir = dirname(fileURLToPath(import.meta.url));
const PROCESSES = ["basic", "agile", "scrum", "cmmi"] as const;
// Fields every process shares; the rest (`Microsoft.VSTS.*`, `Custom.*`) is process-specific.
const SHARED_FIELD = /^System\./;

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

// Paths relative to this folder: the planner's own files, those of `people/` (035), of Find (042) and of the
// Suggestions (043).
const sources = (): string[] =>
  ["", "people", "suggestions", "../find", "../../webview/find"].flatMap((sub) =>
    readdirSync(join(dir, sub))
      .filter((f) => /\.tsx?$/.test(f) && !/(\.test|Fixture)\.tsx?$/.test(f))
      .map((f) => join(sub, f)),
  );

describe("core/planner names no process", () => {
  it("the fixtures give names to look for", () => {
    expect(forbidden().size).toBeGreaterThan(10);
    expect(projectAnswer("agile", "workitems.json")).toBeTruthy();
  });

  it("no source file has a string literal that is a type or state name", () => {
    const names = forbidden();
    const files = sources();
    expect(files.length).toBeGreaterThan(5);
    const found = files.flatMap((file) =>
      literals(readFileSync(join(dir, file), "utf8"))
        .filter((text) => names.has(text))
        .map((text) => `${file}: "${text}"`),
    );
    expect(found).toEqual([]);
  });

  it("no source file names a process-specific field (only System.* is shared)", () => {
    const found = sources().flatMap((file) =>
      literals(readFileSync(join(dir, file), "utf8"))
        .filter(
          (text) =>
            /^(Microsoft\.VSTS|Custom|Microsoft\.[A-Za-z]+\.)[\w.]*/.test(text) &&
            !SHARED_FIELD.test(text),
        )
        // The category ids of the requirement, task and bug levels are named by the constitution; `Custom.<guid>` is a portfolio level id.
        .filter(
          (text) =>
            !/^Microsoft\.(Requirement|Task|Bug)Category$/.test(text) &&
            !text.startsWith("Custom.<"),
        )
        .map((text) => `${file}: "${text}"`),
    );
    expect(found).toEqual([]);
  });
});
