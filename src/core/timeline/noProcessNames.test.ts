import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { projectAnswer } from "../../../test/fixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { STATE_CATEGORIES } from "../process/model";
import { STATION_NAMES } from "../track/stations";

// SC-004 / constitution I: nothing in core/timeline, core/team, core/cards and core/track names a state or a type of one process.
// The names come from the fixtures of the four processes, so the list stays right by itself.

const dir = dirname(fileURLToPath(import.meta.url));
const teamDir = join(dir, "..", "team");
const cardsDir = join(dir, "..", "cards");
const trackDir = join(dir, "..", "track");
const sidebarDir = join(dir, "..", "sidebar");
// 019 SC-001: the sort and the filters of the Work tab.
const pullRequestsDir = join(dir, "..", "pullRequests");
// 020 SC-001: Next names policies, people and levels, never a process.
const SIDEBAR_FILES = ["sort.ts", "filters.ts"];
const PR_FILES = ["next.ts"];
// 020 SC-001: the review clock is about time, never a process.
const reviewsDir = join(dir, "..", "reviews");
const REVIEW_FILES = ["clock.ts", "reviewNotes.ts"];
// 045 constitution I: the capacity edits of the planner's people name no process.
const peopleDir = join(dir, "..", "planner", "people");
const PROCESSES = ["basic", "agile", "scrum", "cmmi"] as const;

const stationLabels = new Set<string>(Object.values(STATION_NAMES));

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

const sourcesOf = (folder: string): { folder: string; file: string }[] =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts") && !f.endsWith(".test.tsx"))
        .map((file) => ({ folder, file }))
    : [];

describe("core/timeline, team, cards and track, and the sort and filters of core/sidebar, name no process", () => {
  it("the fixtures give names to look for", () => {
    const names = forbidden();
    expect(names.size).toBeGreaterThan(10);
    expect(projectAnswer("agile", "workitems.json")).toBeTruthy();
  });

  it("no source file has a string literal that is a state or type name", () => {
    const names = forbidden();
    const files = [
      ...sourcesOf(dir),
      ...sourcesOf(teamDir),
      ...sourcesOf(cardsDir),
      ...sourcesOf(trackDir),
      ...sourcesOf(sidebarDir).filter(({ file }) => SIDEBAR_FILES.includes(file)),
      ...sourcesOf(pullRequestsDir).filter(({ file }) => PR_FILES.includes(file)),
      ...sourcesOf(reviewsDir).filter(({ file }) => REVIEW_FILES.includes(file)),
      ...sourcesOf(peopleDir),
    ];
    expect(files.length).toBeGreaterThan(3);
    expect(files.filter(({ folder }) => folder === sidebarDir)).toHaveLength(2);
    expect(files.filter(({ folder }) => folder === pullRequestsDir)).toHaveLength(1);
    expect(files.filter(({ folder }) => folder === reviewsDir)).toHaveLength(2);
    expect(files.filter(({ folder }) => folder === peopleDir).length).toBeGreaterThan(2);
    const found = files.flatMap(({ folder, file }) =>
      literals(readFileSync(join(folder, file), "utf8"))
        // The track's own station labels are its vocabulary, whatever a process calls its states.
        .filter((text) => names.has(text) && !(file === "stations.ts" && stationLabels.has(text)))
        .map((text) => `${basename(folder)}/${file}: "${text}"`),
    );
    expect(found).toEqual([]);
  });

  // SC-004: the data layer of the whole team knows nothing of the timeline.
  it("no file of core/team imports from core/timeline", () => {
    const found = sourcesOf(teamDir).filter(({ folder, file }) =>
      /from\s+["'][^"']*\/timeline(\/|["'])/.test(readFileSync(join(folder, file), "utf8")),
    );
    expect(found).toEqual([]);
  });
});
