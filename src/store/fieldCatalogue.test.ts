import { describe, expect, it } from "vitest";
import { loadFixture } from "../../test/fixtures";
import { makeGateway } from "../../test/support/fakeGateway";
import { FieldCatalogue } from "./fieldCatalogue";

interface List {
  value: { referenceName: string }[];
}

const PROCESSES = [
  ["basic", "Issue", "issue"],
  ["agile", "User Story", "user-story"],
  ["scrum", "Product Backlog Item", "product-backlog-item"],
  ["cmmi", "Requirement", "requirement"],
] as const;

const projectAnswer = {
  value: [{ referenceName: "Custom.Size", name: "Size", type: "integer", isPicklist: true }],
};

function open(typeAnswer: unknown, failing = { now: false }) {
  const clock = { now: 0 };
  const { gateway, calls } = makeGateway((url) => {
    if (failing.now) return { status: 404, body: {} };
    return { body: url.pathname.endsWith("/_apis/wit/fields") ? projectAnswer : typeAnswer };
  });
  return { catalogue: new FieldCatalogue(gateway, () => clock.now), calls, clock, failing };
}

describe("FieldCatalogue (API-WI-14, API-PROCX-20)", () => {
  it.each(PROCESSES)("%s: reads the fields of %s once and keeps them", async (slug, type, file) => {
    const answer = loadFixture(`${slug}/type-fields/${file}.json`) as List;
    const t = open(answer);
    const first = await t.catalogue.typeFields("o", "P", type);
    expect(first.map((f) => f.referenceName)).toEqual(answer.value.map((f) => f.referenceName));
    await t.catalogue.typeFields("o", "p", type.toUpperCase());
    expect(t.calls).toHaveLength(1);
  });

  it("keeps both reads for an hour, and clear forgets them", async () => {
    const t = open({ value: [] });
    const read = async () => {
      await t.catalogue.projectFields("o", "P");
      await t.catalogue.typeFields("o", "P", "Bug");
    };
    await read();
    t.clock.now = 60 * 60 * 1000 - 1;
    await read();
    expect(t.calls).toHaveLength(2);
    t.clock.now += 1;
    await read();
    expect(t.calls).toHaveLength(4);
    t.catalogue.clear();
    await read();
    expect(t.calls).toHaveLength(6);
  });

  it("gives the project's fields with their kind", async () => {
    const t = open({ value: [] });
    expect(await t.catalogue.projectFields("o", "P")).toEqual(projectAnswer.value);
  });

  it("a failed read rejects and is not kept", async () => {
    const t = open({ value: [] }, { now: true });
    await expect(t.catalogue.projectFields("o", "P")).rejects.toBeDefined();
    await expect(t.catalogue.typeFields("o", "P", "Bug")).rejects.toBeDefined();
    t.failing.now = false;
    await expect(t.catalogue.projectFields("o", "P")).resolves.toHaveLength(1);
    await expect(t.catalogue.typeFields("o", "P", "Bug")).resolves.toEqual([]);
  });
});
