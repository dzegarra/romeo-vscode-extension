import { describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../../test/support/fakeGateway";
import { LINKS_TOP, queryIds, queryLinks } from "./wiql";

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

describe("queryLinks", () => {
  it("posts a link query and groups the links by source, as relations", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          workItemRelations: [
            { rel: null, source: null, target: { url: "https://x/_apis/wit/workItems/1" } },
            {
              rel: "System.LinkTypes.Dependency-Forward",
              source: { id: 1 },
              target: { url: "https://x/_apis/wit/workItems/2" },
            },
            {
              rel: "System.LinkTypes.Related",
              source: { id: 1 },
              target: { url: "https://x/_apis/wit/workItems/3" },
            },
          ],
        },
      },
    ]);
    const links = await queryLinks(gateway, "o", "P", [1, 2, 1]);
    expect(links.get(1)).toEqual([
      { rel: "System.LinkTypes.Dependency-Forward", url: "https://x/_apis/wit/workItems/2" },
      { rel: "System.LinkTypes.Related", url: "https://x/_apis/wit/workItems/3" },
    ]);
    expect(links.has(2)).toBe(false);
    const { query } = sentBody(calls[0]!.init) as { query: string };
    expect(query).toContain("FROM WorkItemLinks WHERE [Source].[System.Id] IN (1, 2)");
    expect(query).toContain("MODE (MustContain)");
    expect(calls[0]!.url.searchParams.get("$top")).toBe(String(LINKS_TOP));
  });

  it("fails on a full answer rather than draw a plan with links missing", async () => {
    const row = { rel: "System.LinkTypes.Related", source: { id: 1 }, target: { url: "u" } };
    const { gateway } = makeGateway([
      { body: { workItemRelations: Array.from({ length: LINKS_TOP }, () => row) } },
    ]);
    await expect(queryLinks(gateway, "o", "P", [1])).rejects.toThrow(/more than one query/);
  });

  it("asks nothing for no ids", async () => {
    const { gateway, calls } = makeGateway([]);
    expect((await queryLinks(gateway, "o", "P", [])).size).toBe(0);
    expect(calls).toHaveLength(0);
  });
});
