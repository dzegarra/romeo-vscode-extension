import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { detailsInputsOf, itemsOf } from "../../../test/support/detailsFixtures";
import type { Sprint } from "../sprints/model";
import { buildDependencies } from "./dependencies";
import type { DetailsInputs } from "./inputs";

const rel = (kind: "Reverse" | "Forward", id: number) => ({
  rel: `System.LinkTypes.Dependency-${kind}`,
  url: `https://x/_apis/wit/workItems/${id}`,
});
const sprint = (n: number, start?: string, finish?: string): Sprint => ({
  id: `s${n}`,
  name: `Sprint ${n}`,
  path: `P\\Sprint ${n}`,
  ...(start ? { start } : {}),
  ...(finish ? { finish } : {}),
});

describe.each(PROJECT_SLUGS)("buildDependencies (012/FR-013) on %s", (slug) => {
  const base = detailsInputsOf(slug, itemsOf(slug)[0]!.id);
  const t = base.process!.types.find(
    (x) =>
      !x.disabled &&
      x.states.some((s) => s.category === "Completed") &&
      x.states.some((s) => s.category === "InProgress" || s.category === "Proposed"),
  )!;
  const stateOf = (c: string) => t.states.find((s) => s.category === c)!.name;
  const open = t.states.find((s) => s.category === "InProgress" || s.category === "Proposed")!.name;
  const done = stateOf("Completed");

  const make = (
    sprints: Sprint[],
    ownPath: string | undefined,
    predState = open,
    predPath: string | undefined = "p\\sprint 1",
  ): DetailsInputs => ({
    ...base,
    sprints,
    item: {
      id: 50,
      fields: {
        "System.Title": "T",
        ...(ownPath ? { "System.IterationPath": ownPath } : {}),
      },
      project: "P",
      type: t.name,
      state: open,
      relations: [
        rel("Reverse", 20),
        rel("Reverse", 10),
        rel("Forward", 31),
        rel("Forward", 30),
        rel("Reverse", 99),
      ],
    },
    linked: [
      {
        id: 10,
        type: t.name,
        state: predState,
        title: "Ten",
        ...(predPath ? { iterationPath: predPath } : {}),
      },
      { id: 20, type: t.name, state: open, title: "Twenty" },
      {
        id: 30,
        type: t.name,
        state: done,
        title: "Thirty",
        iterationPath: "P\\Sprint 2",
      },
    ],
  });
  const run = (i: DetailsInputs) => buildDependencies(i.item!, i);

  it("lists predecessors and successors in id order, unreadable ones left out", () => {
    const m = run(
      make(
        [sprint(1, "2026-01-01", "2026-01-14"), sprint(2, "2026-01-15", "2026-01-28")],
        "P\\Sprint 2",
      ),
    );
    expect(m.predecessors.map((p) => p.id)).toEqual([10, 20]);
    expect(m.successors.map((p) => p.id)).toEqual([30]);
    expect(m.predecessors[0]).toMatchObject({
      title: "Ten",
      state: open,
      sprint: "Sprint 1",
    });
    expect(m.successors[0]).toMatchObject({
      sprint: "Sprint 2",
      state: done,
      risk: false,
    });
    expect(m.predecessors[1]!.sprint).toBeUndefined();
  });

  it("category and colour come from the process, absent when the state is unknown", () => {
    const m = run(make([], undefined));
    const own = t.states.find((s) => s.name === open)!;
    expect(m.predecessors[0]!.category).toBe(own.category);
    if (own.color) expect(m.predecessors[0]!.stateColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    const u = run(make([], undefined, "No such state"));
    expect(u.predecessors[0]!.category).toBeUndefined();
    expect(u.predecessors[0]!.stateColor).toBeUndefined();
  });

  it("risk when the open predecessor's sprint ends after this item's sprint starts", () => {
    // Same sprint: finish > start.
    const same = run(make([sprint(1, "2026-01-01", "2026-01-14")], "P\\Sprint 1"));
    expect(same.predecessors[0]!.risk).toBe(true);
    // Predecessor's sprint ends before: no risk.
    const before = run(
      make(
        [sprint(1, "2026-01-01", "2026-01-14"), sprint(2, "2026-01-15", "2026-01-28")],
        "P\\Sprint 2",
      ),
    );
    expect(before.predecessors[0]!.risk).toBe(false);
    // Predecessor in a later sprint: risk.
    const later = run(
      make(
        [sprint(1, "2026-02-01", "2026-02-14"), sprint(2, "2026-01-15", "2026-01-28")],
        "P\\Sprint 2",
      ),
    );
    expect(later.predecessors[0]!.risk).toBe(true);
  });

  it("no risk when the predecessor is completed", () => {
    const m = run(
      make(
        [sprint(1, "2026-02-01", "2026-02-14"), sprint(2, "2026-01-15", "2026-01-28")],
        "P\\Sprint 2",
        done,
      ),
    );
    expect(m.predecessors[0]!.risk).toBe(false);
  });

  it("no mark without a sprint on either side, or without dates", () => {
    expect(
      run(make([sprint(1, "2026-01-01", "2026-01-14")], undefined)).predecessors[0]!.risk,
    ).toBe(false);
    expect(
      run(make([sprint(2, "2026-01-01", "2026-01-14")], "P\\Sprint 2")).predecessors[0]!.risk,
    ).toBe(false);
    expect(
      run(make([sprint(1, "2026-01-01", "2026-01-14"), sprint(2)], "P\\Sprint 2")).predecessors[0]!
        .risk,
    ).toBe(false);
    expect(
      run(make([sprint(1), sprint(2, "2026-01-15", "2026-01-28")], "P\\Sprint 2")).predecessors[0]!
        .risk,
    ).toBe(false);
  });

  it("an unknown state gives no mark", () => {
    const m = run(
      make(
        [sprint(1, "2026-02-01", "2026-02-14"), sprint(2, "2026-01-15", "2026-01-28")],
        "P\\Sprint 2",
        "No such state",
      ),
    );
    expect(m.predecessors[0]!.risk).toBe(false);
  });
});
