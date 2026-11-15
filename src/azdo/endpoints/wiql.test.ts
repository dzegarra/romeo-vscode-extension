import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import { queryIds } from "./wiql";

describe("queryIds", () => {
  it("posts the query as a read, returns ids and asOf", async () => {
    const { gateway, calls } = makeGateway([
      { body: { asOf: "2026-11-14T10:00:00Z", workItems: [{ id: 12 }, { id: 16 }] } },
    ]);
    expect(
      await queryIds(gateway, "o", "My Agile Project", "SELECT", { timePrecision: true }),
    ).toEqual({ ids: [12, 16], asOf: "2026-11-14T10:00:00Z" });
    expect(calls[0]!.url.pathname).toBe("/o/My%20Agile%20Project/_apis/wit/wiql");
    expect(calls[0]!.url.searchParams.get("timePrecision")).toBe("true");
    expect(sentBody(calls[0]!.init)).toEqual({ query: "SELECT" });
  });
});
