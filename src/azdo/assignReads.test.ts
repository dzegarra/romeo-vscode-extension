import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import { descendantsQuery, headOf, personOf, readDescendants, readHeads } from "./assignReads";

const identity = {
  displayName: "Ann Lee",
  uniqueName: "ann@example.test",
  descriptor: "aad.QUJDREVGRw",
};

describe("personOf and headOf", () => {
  it("reads the names and the photo key", () => {
    expect(personOf(identity)).toEqual({
      name: "Ann Lee",
      uniqueName: "ann@example.test",
      photoKey: "aad.QUJDREVGRw",
    });
    expect(personOf({ displayName: "Bo" })).toEqual({ name: "Bo" });
    expect(personOf("x")).toBeUndefined();
    expect(personOf({})).toBeUndefined();
  });

  it("maps a work item to a head", () => {
    expect(
      headOf({
        id: 5,
        rev: 1,
        url: "u",
        fields: {
          "System.Title": "T",
          "System.WorkItemType": "Kind",
          "System.Parent": 4,
          "System.AssignedTo": { displayName: "Bo" },
        },
      }),
    ).toEqual({ id: 5, title: "T", type: "Kind", parentId: 4, assignee: { name: "Bo" } });
  });
});

describe("readHeads", () => {
  it("reads nothing for no ids and one batch otherwise", async () => {
    const { gateway, calls } = makeGateway([
      { body: { value: [{ id: 2, rev: 1, url: "u", fields: { "System.Title": "A" } }] } },
    ]);
    expect(await readHeads(gateway, "o", [])).toEqual([]);
    expect(await readHeads(gateway, "o", [2])).toEqual([{ id: 2, title: "A", type: "" }]);
    expect(calls).toHaveLength(1);
  });
});

describe("readDescendants", () => {
  it("asks one recursive tree query, then reads the assignees and states in one batch", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          workItemRelations: [
            { source: null, target: { id: 1 } },
            { source: { id: 1 }, target: { id: 2 } },
            { source: { id: 2 }, target: { id: 3 } },
          ],
        },
      },
      {
        body: {
          value: [
            {
              id: 2,
              rev: 1,
              url: "u",
              fields: { "System.WorkItemType": "K", "System.State": "Gone" },
            },
            {
              id: 3,
              rev: 1,
              url: "u",
              fields: {
                "System.WorkItemType": "K",
                "System.State": "Live",
                "System.AssignedTo": { displayName: "Lee" },
              },
            },
          ],
        },
      },
    ]);
    const { edges, facts } = await readDescendants(
      gateway,
      "o",
      "My Project",
      1,
      (_type, state) => state === "Gone",
    );
    expect(edges).toEqual([
      { source: null, target: 1 },
      { source: 1, target: 2 },
      { source: 2, target: 3 },
    ]);
    expect(facts.get(2)).toEqual({ removed: true });
    expect(facts.get(3)).toEqual({ assignee: { name: "Lee" }, removed: false });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/wit/wiql");
    expect(sentBody(calls[0]!.init)).toEqual({ query: descendantsQuery(1) });
    expect(descendantsQuery(1)).toContain("MODE (Recursive)");
  });

  it("refuses a full answer: counts from half a tree would look true", async () => {
    const rows = Array.from({ length: 20_000 }, (_, i) => ({
      source: { id: 1 },
      target: { id: i + 2 },
    }));
    const { gateway } = makeGateway([{ body: { workItemRelations: rows } }]);
    await expect(readDescendants(gateway, "o", "p", 1, () => false)).rejects.toThrow(
      "more than one query",
    );
  });
});
