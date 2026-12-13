import { describe, expect, it } from "vitest";
import { structureLinkUrl } from "./links";

const ORG = "https://dev.azure.com/acme";

describe("structureLinkUrl (049 T015, API-WEB-1)", () => {
  it("builds the project pages", () => {
    expect(structureLinkUrl(ORG, "P", "projectIterations")).toBe(
      "https://dev.azure.com/acme/P/_settings/work?_a=iterations",
    );
    expect(structureLinkUrl(ORG, "P", "projectAreas")).toBe(
      "https://dev.azure.com/acme/P/_settings/work?_a=areas",
    );
  });

  it("builds the team pages with the team id", () => {
    expect(structureLinkUrl(ORG, "P", "teamIterations", "g-1")).toBe(
      "https://dev.azure.com/acme/P/_settings/work-team?teamId=g-1&_a=iterations",
    );
    expect(structureLinkUrl(ORG, "P", "teamAreas", "g-1")).toBe(
      "https://dev.azure.com/acme/P/_settings/work-team?teamId=g-1&_a=areas",
    );
  });

  it("has no team page without a team id", () => {
    expect(structureLinkUrl(ORG, "P", "teamAreas")).toBeUndefined();
  });

  it("encodes the project and the team id", () => {
    expect(structureLinkUrl(ORG, "My Scrum/project", "projectAreas")).toBe(
      "https://dev.azure.com/acme/My%20Scrum%2Fproject/_settings/work?_a=areas",
    );
    expect(structureLinkUrl(ORG, "P", "teamAreas", "a&b=c d")).toBe(
      "https://dev.azure.com/acme/P/_settings/work-team?teamId=a%26b%3Dc%20d&_a=areas",
    );
  });

  it("accepts a trailing slash and both organization URL forms", () => {
    expect(structureLinkUrl(`${ORG}/`, "P", "projectAreas")).toBe(
      "https://dev.azure.com/acme/P/_settings/work?_a=areas",
    );
    expect(structureLinkUrl("https://acme.visualstudio.com/", "P", "teamIterations", "g")).toBe(
      "https://acme.visualstudio.com/P/_settings/work-team?teamId=g&_a=iterations",
    );
  });
});
