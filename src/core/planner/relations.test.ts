import { describe, expect, it } from "vitest";
import {
  REL_PREDECESSOR,
  REL_RELATED,
  relationOps,
  relationTarget,
  type FreshRelations,
} from "./relations";

const fresh: FreshRelations = {
  id: 7,
  rev: 3,
  base: "https://dev.azure.com/o/p/_apis/wit/workItems",
  relations: [
    { rel: REL_RELATED, url: "https://dev.azure.com/o/p/_apis/wit/workItems/11" },
    { rel: REL_PREDECESSOR, url: "https://dev.azure.com/o/p/_apis/wit/workItems/12" },
  ],
};

describe("relations of a work item (PLANNER-83)", () => {
  it("reads the target of a relation URL", () => {
    expect(relationTarget(fresh.relations[1]?.url ?? "")).toBe(12);
    expect(relationTarget("https://x/other")).toBeUndefined();
  });

  it("removes by index of the fresh read, then adds at the end", () => {
    expect(
      relationOps(fresh, {
        remove: { rel: REL_PREDECESSOR, id: 12 },
        add: { rel: REL_RELATED, id: 12 },
      }),
    ).toEqual({
      ops: [
        { op: "remove", path: "/relations/1" },
        {
          op: "add",
          path: "/relations/-",
          value: { rel: REL_RELATED, url: `${fresh.base}/12` },
        },
      ],
    });
  });

  it("is an error when the link to remove is gone or the one to add is there", () => {
    expect(relationOps(fresh, { remove: { rel: REL_RELATED, id: 99 } })).toHaveProperty("error");
    expect(relationOps(fresh, { add: { rel: REL_RELATED, id: 11 } })).toHaveProperty("error");
  });
});
