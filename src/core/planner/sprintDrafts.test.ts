import { describe, expect, it } from "vitest";
import { buildCadences, type Cadence } from "./cadences";
import { parseDay } from "./dates";
import type { TeamSprint } from "./release";
import {
  checkSprints,
  dialogTitle,
  sprintHeading,
  planSprints,
  sprintDrafts,
  sprintLine,
  sprintRun,
  sprintSummary,
  usualWeekdays,
  weekdayName,
  type SiblingIteration,
  type SprintContext,
  type SprintDraft,
  type SprintRun,
} from "./sprintDrafts";

const d = (iso: string): number => parseDay(iso) as number;
const sp = (team: string, path: string, start: string, end: string): TeamSprint => ({
  team,
  path,
  name: path.slice(path.lastIndexOf("\\") + 1),
  start: d(start),
  end: d(end),
});

// Wednesday to Tuesday; A and B share their sprints.
const cadenceOf = (sprints: TeamSprint[], teams: string[], until = "2027-01-19"): Cadence =>
  buildCadences(sprints, teams, d(until))[0] as Cadence;
const shared = cadenceOf(
  ["A", "B"].flatMap((team) => [
    sp(team, "P\\R1\\Sprint 06", "2026-12-09", "2026-12-22"),
    sp(team, "P\\R1\\Sprint 07", "2026-12-23", "2027-01-05"),
  ]),
  ["A", "B"],
  "2027-01-20",
);

/** The run from the `index`-th projected sprint. */
const runOf = (cadence: Cadence, index = 0): SprintRun =>
  sprintRun(cadence, cadence.sprints.filter((s) => s.projected)[index]?.start ?? 0) as SprintRun;

const context = (over: Partial<SprintContext> = {}): SprintContext => ({
  siblings: [],
  usual: usualWeekdays(shared.sprints),
  previousEnd: d("2027-01-05"),
  previousLabel: "Sprint 07",
  labels: ["Sprint 08", "Sprint 09"],
  others: [],
  workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  ...over,
});
const sibling = (name: string, start?: string, end?: string): SiblingIteration => ({
  parent: "P\\R1",
  name,
  id: `id-${name}`,
  ...(start && end ? { start: d(start), end: d(end) } : {}),
});
const draft = (start: string, end: string, ...names: string[]): SprintDraft => ({
  ...(start ? { start: d(start) } : {}),
  ...(end ? { end: d(end) } : {}),
  iterations: (names.length ? names : ["Sprint 08"]).map((name) => ({
    name,
    parent: "P\\R1",
    teams: ["A"],
    after: "P\\R1\\Sprint 07",
  })),
});
const texts = (issues: readonly { text: string }[] | undefined): string[] =>
  (issues ?? []).map((i) => i.text);

describe("drafts", () => {
  it("teams that share their last sprint share the new one, numbered on with its zeros", () => {
    const drafts = sprintDrafts(runOf(shared), []);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toEqual({
      start: d("2027-01-06"),
      end: d("2027-01-19"),
      iterations: [
        { name: "Sprint 08", parent: "P\\R1", teams: ["A", "B"], after: "P\\R1\\Sprint 07" },
      ],
    });
    expect(drafts[1]?.iterations[0]?.name).toBe("Sprint 09");
  });

  it("each team with its own iteration keeps its own name and parent; no number, no name", () => {
    const cadence = cadenceOf(
      [
        sp("A", "P\\A Sprint 7", "2026-12-23", "2027-01-05"),
        sp("B", "P\\B\\March A", "2026-12-23", "2027-01-05"),
      ],
      ["A", "B"],
    );
    expect(sprintDrafts(runOf(cadence), [])[0]?.iterations).toEqual([
      { name: "A Sprint 8", parent: "P", teams: ["A"], after: "P\\A Sprint 7" },
      { name: "", parent: "P\\B", teams: ["B"], after: "P\\B\\March A" },
    ]);
  });

  it("an iteration that exists with dates gives the sprint its dates", () => {
    const drafts = sprintDrafts(runOf(shared), [sibling("sprint 08", "2027-01-07", "2027-01-20")]);
    expect(drafts[0]).toMatchObject({ start: d("2027-01-07"), end: d("2027-01-20") });
    expect(drafts[1]).toMatchObject({ start: d("2027-01-20") });
  });

  it("a later sprint alone keeps its own number; its run ends at the next created one", () => {
    expect(sprintDrafts(runOf(shared, 1), []).map((x) => x.iterations[0]?.name)).toEqual([
      "Sprint 09",
    ]);
    const skipped = cadenceOf(
      [
        sp("A", "P\\R1\\Sprint 07", "2026-12-23", "2027-01-05"),
        sp("A", "P\\R1\\Sprint 09", "2027-01-20", "2027-02-02"),
      ],
      ["A"],
      "2027-02-05",
    );
    const missing = runOf(skipped);
    expect(missing.after.label).toBe("Sprint 07");
    expect(sprintDrafts(missing, [])).toMatchObject([
      { start: d("2027-01-06"), end: d("2027-01-19"), iterations: [{ name: "Sprint 08" }] },
    ]);
    expect(sprintDrafts(runOf(skipped, 1), [])[0]?.iterations[0]?.name).toBe("Sprint 10");
    expect(sprintRun(skipped, d("2027-01-20"))).toBeUndefined();
  });

  it("sprints a move needs, not adjacent: each follows the created sprint before it", () => {
    const cadence = cadenceOf(
      [
        sp("A", "P\\R1\\Sprint 07", "2026-12-23", "2027-01-05"),
        sp("B", "P\\R1\\Sprint 07", "2026-12-23", "2027-01-05"),
        sp("A", "P\\R2\\Sprint 9", "2027-01-20", "2027-02-02"),
        sp("B", "P\\R2\\Sprint 9", "2027-01-20", "2027-02-02"),
      ],
      ["A", "B"],
      "2027-03-02",
    );
    const run = sprintRun(cadence, [d("2027-02-17"), d("2027-01-06")]) as SprintRun;
    // Sprint 10 (Feb 3) is projected and not needed: it is left out.
    expect(
      sprintDrafts(run, []).map((x) => x.iterations.map((i) => `${i.parent} ${i.name}`)),
    ).toEqual([["P\\R1 Sprint 08"], ["P\\R2 Sprint 11"]]);
    expect(sprintRun(cadence, [d("2027-01-06"), d("2027-01-20")])).toBeUndefined();
  });

  it("warns against the created sprint between two drafts, naming it once", () => {
    const previous = {
      1: { label: "Sprint 9", start: d("2027-01-20"), end: d("2027-02-02"), teams: ["A"] },
    };
    const others = [{ team: "A", label: "Sprint 9", start: d("2027-01-20"), end: d("2027-02-02") }];
    const [, second] = checkSprints(
      [draft("2027-01-06", "2027-01-19"), draft("2027-02-01", "2027-02-16", "Sprint 10")],
      context({ previous, others }),
    );
    expect(texts(second?.warnings).filter((t) => t.includes("Sprint 9"))).toEqual([
      "Overlaps Sprint 9, which ends on Feb 2.",
    ]);
  });

  it("weekdays: the usual ones of the cadence", () => {
    expect(weekdayName(d("2026-12-23"))).toBe("Wednesday");
    expect(usualWeekdays(shared.sprints)).toEqual({ start: 3, end: 2 });
  });
});

describe("checks", () => {
  it("the defaults are clean", () => {
    expect(checkSprints(sprintDrafts(runOf(shared), []), context())).toEqual([
      { warnings: [], blocks: [], exists: [false] },
      { warnings: [], blocks: [], exists: [false] },
    ]);
  });

  it("warns about another weekday, with the nearest day that fits", () => {
    const [check] = checkSprints([draft("2027-01-07", "2027-01-18")], context());
    expect(check?.blocks).toEqual([]);
    expect(texts(check?.warnings)).toEqual([
      "Starts on a Thursday. Most sprints of this release start on a Wednesday: the nearest is Jan 6.",
      "Ends on a Monday. Most sprints of this release end on a Tuesday: the nearest is Jan 19.",
      "1 working day (Jan 6) is between Sprint 07 and this sprint.",
    ]);
  });

  it("warns about an overlap with the previous sprint and with a team's other sprint", () => {
    const [check] = checkSprints(
      [draft("2026-12-30", "2027-01-19")],
      context({
        others: [{ team: "B", label: "Hardening", start: d("2027-01-11"), end: d("2027-01-12") }],
      }),
    );
    expect(texts(check?.warnings)).toEqual([
      "Overlaps Sprint 07, which ends on Jan 5.",
      "B already has Hardening on Jan 11 – 12.",
    ]);
  });

  it("blocks bad names, a name twice, missing dates and an end before the start", () => {
    const names = ["", "a/b", "CON", "x".repeat(256), "Twin", "twin"];
    const [check] = checkSprints([draft("2027-01-06", "2027-01-19", ...names)], context());
    expect(check?.blocks.map((b) => b.iteration)).toEqual([0, 1, 2, 3, 5]);
    expect(texts(check?.blocks).at(-1)).toBe("Two iterations have this name in R1.");
    expect(texts(checkSprints([draft("2027-01-19", "2027-01-06")], context())[0]?.blocks)).toEqual([
      "The end is before the start.",
    ]);
    expect(checkSprints([draft("", "")], context())[0]?.blocks.map((b) => b.field)).toEqual([
      "start",
      "end",
    ]);
  });

  it("an existing iteration is reused with the same dates, else blocks", () => {
    const drafts = [draft("2027-01-06", "2027-01-19")];
    const check = (s: SiblingIteration) => checkSprints(drafts, context({ siblings: [s] }))[0];
    expect(check(sibling("Sprint 08", "2027-01-06", "2027-01-19"))).toMatchObject({
      blocks: [],
      exists: [true],
    });
    expect(texts(check(sibling("Sprint 08", "2027-01-07", "2027-01-20"))?.blocks)).toEqual([
      "Sprint 08 exists with other dates, Jan 7 – 20. Use those dates or another name.",
    ]);
    expect(texts(check(sibling("Sprint 08"))?.blocks)).toEqual([
      "Sprint 08 exists with no dates. Use another name.",
    ]);
  });
});

describe("plan", () => {
  it("per sprint, the iteration and then its teams", () => {
    const plan = planSprints(sprintDrafts(runOf(shared), []), context());
    expect(plan.title).toBe("Created Sprint 08 and Sprint 09 for 2 teams");
    expect(plan.steps.map((s) => [s.kind, s.kind === "add" ? s.team : "", s.path])).toEqual([
      ["create", "", "P\\R1\\Sprint 08"],
      ["add", "A", "P\\R1\\Sprint 08"],
      ["add", "B", "P\\R1\\Sprint 08"],
      ["create", "", "P\\R1\\Sprint 09"],
      ["add", "A", "P\\R1\\Sprint 09"],
      ["add", "B", "P\\R1\\Sprint 09"],
    ]);
    expect(plan.steps.slice(0, 2).map(sprintLine)).toEqual([
      "created Sprint 08 (2027-01-06 → 2027-01-19)",
      "Sprint 08 added to A",
    ]);
    expect(sprintSummary(sprintDrafts(runOf(shared), []), context())).toBe(
      "Creates 2 iterations and adds them to 2 teams",
    );
  });

  it("an existing iteration is only added, with its id", () => {
    const drafts = sprintDrafts(runOf(shared), []);
    const has = context({ siblings: [sibling("Sprint 08", "2027-01-06", "2027-01-19")] });
    expect(planSprints(drafts, has).steps[0]).toMatchObject({ kind: "add", id: "id-Sprint 08" });
    expect(sprintSummary(drafts, has)).toBe("Creates 1 iteration, adds 1 that exists, for 2 teams");
    expect(sprintSummary(drafts.slice(0, 1), has)).toBe("Adds 1 iteration that exists to 2 teams");
  });

  it("nothing is planned when a check blocks or there is no sprint", () => {
    expect(planSprints([draft("", "")], context())).toMatchObject({
      steps: [],
      refusal: "Type a date.",
    });
    expect(planSprints([], context()).refusal).toBe("No sprint to create.");
  });

  it("the footer counts the fields; titles and headings number only a sprint with no name", () => {
    expect(sprintSummary([draft("", "")], context())).toBe("2 fields to correct");
    expect(dialogTitle(["Sprint 08", "Sprint 09", "Sprint 10"])).toBe(
      "Create Sprint 08, Sprint 09 and Sprint 10",
    );
    expect(dialogTitle(["", ""])).toBe("Create the next 2 sprints");
    expect(dialogTitle([""])).toBe("Create the next sprint");
    expect(sprintHeading(context(), 1, 2)).toBe("Sprint 09");
    expect(sprintHeading(context({ labels: [""] }), 0, 1)).toBe("New sprint");
    expect(sprintHeading(context({ labels: ["", ""] }), 1, 2)).toBe("New sprint 2");
  });
});
