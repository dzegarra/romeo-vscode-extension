import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import { readWorkItems } from "./batch";

function scripted() {
  return makeGateway((_url, init) => {
    const body = sentBody<{ ids: number[] }>(init);
    return {
      body: {
        count: body.ids.length,
        value: body.ids.map((id) => (id === 13 ? null : { id, rev: 1, fields: {}, url: "" })),
      },
    };
  });
}

describe("readWorkItems (006/FR-003)", () => {
  it("splits ids by 200, de-duplicates and keeps the order", async () => {
    const { gateway, calls } = scripted();
    const ids = [...Array.from({ length: 450 }, (_, i) => i + 100), 100];
    const items = await readWorkItems(gateway, "o", ids, { fields: ["System.Id"] });
    expect(calls.map((c) => sentBody<{ ids: number[] }>(c.init).ids.length)).toEqual([
      200, 200, 50,
    ]);
    expect(items).toHaveLength(450);
  });

  it("sends errorPolicy omit and drops the unreadable ids (API-WI-2)", async () => {
    const { gateway, calls } = scripted();
    const items = await readWorkItems(gateway, "o", [12, 13, 14], { expand: "relations" });
    expect(items.map((w) => w.id)).toEqual([12, 14]);
    expect(sentBody(calls[0]!.init)).toEqual({
      ids: [12, 13, 14],
      errorPolicy: "omit",
      $expand: "relations",
    });
  });

  it("sends fields xor $expand (API-WI-1)", async () => {
    const { gateway, calls } = scripted();
    await readWorkItems(gateway, "o", [1], { fields: ["System.Title"] });
    const body = sentBody(calls[0]!.init);
    expect(body).toHaveProperty("fields");
    expect(body).not.toHaveProperty("$expand");
  });

  it("no ids → no request", async () => {
    const { gateway, calls } = scripted();
    expect(await readWorkItems(gateway, "o", [], { expand: "relations" })).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});
