import { describe, expect, it } from "vitest";
import { dependencyCheck, dependencyTarget, DEPENDENCY_REL } from "./dependencyLink";

const BASE = "https://example.test/org/_apis/wit/workItems";
const links = (...r: { rel: string; id: number }[]) =>
  r.map(({ rel, id }) => ({ rel, url: `${BASE}/${id}` }));

describe("dependencyCheck (017 FR-010, API-WI-23)", () => {
  it("offers a new link", () => {
    expect(dependencyCheck({ id: 24, relations: [] }, "predecessor", 31)).toBeUndefined();
    expect(dependencyCheck({ id: 24 }, "successor", 31)).toBeUndefined();
  });

  it("refuses the item's own id", () => {
    expect(dependencyCheck({ id: 24 }, "predecessor", 24)).toBe(
      "A work item cannot be its own predecessor.",
    );
    expect(dependencyCheck({ id: 24 }, "successor", 24)).toBe(
      "A work item cannot be its own successor.",
    );
  });

  it("refuses a link that is already there (the server would answer 200 and change nothing)", () => {
    const relations = links({ rel: DEPENDENCY_REL.successor, id: 31 });
    expect(dependencyCheck({ id: 24, relations }, "successor", 31)).toBe(
      "#31 is already a successor of 24.",
    );
  });

  it("refuses the reverse link (a loop of two)", () => {
    const relations = links({ rel: DEPENDENCY_REL.successor, id: 31 });
    expect(dependencyCheck({ id: 24, relations }, "predecessor", 31)).toBe(
      "#31 is already a successor of 24: it cannot be both.",
    );
    const other = links({ rel: DEPENDENCY_REL.predecessor, id: 31 });
    expect(dependencyCheck({ id: 24, relations: other }, "successor", 31)).toBe(
      "#31 is already a predecessor of 24: it cannot be both.",
    );
  });

  it("ignores other link types and other items", () => {
    const relations = links(
      { rel: "System.LinkTypes.Related", id: 31 },
      { rel: DEPENDENCY_REL.successor, id: 32 },
    );
    expect(dependencyCheck({ id: 24, relations }, "predecessor", 31)).toBeUndefined();
  });
});

describe("dependencyTarget", () => {
  it("is the item's own URL with the other id, whatever the org", () => {
    expect(dependencyTarget(`${BASE}/24`, 31)).toBe(`${BASE}/31`);
  });
});
