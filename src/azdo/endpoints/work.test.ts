import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import {
  PROJECT_SLUGS,
  cardSettingsAnswer,
  isErrorAnswer,
  projectFixture,
} from "../../../test/fixtures";
import { cardSettings } from "./work";

describe("cardSettings (API-BOARD-9)", () => {
  it("asks the level's id as the board and keeps the field order per type", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          cards: {
            Bug: [
              { fieldIdentifier: "System.Id" },
              { fieldIdentifier: "System.Tags", displayFormat: "x" },
            ],
          },
        },
      },
    ]);
    expect(
      await cardSettings(gateway, "o", "My Project", "My Team", "Microsoft.RequirementCategory"),
    ).toEqual({
      Bug: ["System.Id", "System.Tags"],
    });
    expect(calls[0]!.url.pathname).toBe(
      "/o/My%20Project/My%20Team/_apis/work/boards/Microsoft.RequirementCategory/cardsettings",
    );
    expect(calls[0]!.url.searchParams.get("api-version")).toBe("7.1");
  });

  it("tolerates a missing cards object and malformed entries", async () => {
    const a = makeGateway([{ body: {} }]);
    expect(await cardSettings(a.gateway, "o", "p", "t", "b")).toEqual({});
    const b = makeGateway([
      { body: { cards: { T: [{}, { fieldIdentifier: 3 }, { fieldIdentifier: "A" }], U: null } } },
    ]);
    expect(await cardSettings(b.gateway, "o", "p", "t", "b")).toEqual({ T: ["A"], U: [] });
  });

  it("parses the recorded answers of the four projects", async () => {
    let checked = 0;
    for (const slug of PROJECT_SLUGS) {
      const project = projectFixture(slug);
      for (const team of project.teams) {
        for (const level of [
          "Microsoft.RequirementCategory",
          "Microsoft.FeatureCategory",
          "Microsoft.EpicCategory",
        ]) {
          let answer;
          try {
            answer = cardSettingsAnswer<{ cards: Record<string, unknown> }>(slug, team.name, level);
          } catch {
            continue; // not recorded for this team and level
          }
          if (isErrorAnswer(answer)) continue;
          const { gateway } = makeGateway([{ body: answer }]);
          const parsed = await cardSettings(gateway, "o", project.name, team.name, level);
          expect(Object.keys(parsed)).toEqual(Object.keys(answer.cards));
          for (const fields of Object.values(parsed)) {
            expect(fields.length).toBeGreaterThan(0);
            expect(fields).toContain("System.Title");
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(8);
  });
});
