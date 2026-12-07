import { describe, expect, it } from "vitest";
import { capacityPageUrl } from "./capacityUrl.ts";

const c = { org: "example-org", project: "Example Project" };

describe("capacityPageUrl", () => {
  it("builds the team's Capacity page from the iteration path", () => {
    expect(capacityPageUrl(c, "Team A", "Example Project\\Sprint 1")).toBe(
      "https://dev.azure.com/example-org/Example%20Project/_sprints/capacity/Team%20A/Example%20Project/Sprint%201",
    );
  });
  it("puts the project in front of a bare sprint name", () => {
    expect(capacityPageUrl(c, "Team A", "Sprint 1")).toContain(
      "/Team%20A/Example%20Project/Sprint%201",
    );
  });
});
