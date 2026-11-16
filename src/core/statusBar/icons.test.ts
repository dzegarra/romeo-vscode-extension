import { describe, expect, it } from "vitest";
import { loadFixture, PROJECT_SLUGS } from "../../../test/fixtures";
import { codiconOf, UNKNOWN_CODICON } from "./icons";

const FIXED_SET = [
  "icon_book",
  "icon_insect",
  "icon_clipboard",
  "icon_crown",
  "icon_trophy",
  "icon_list",
  "icon_test_beaker",
  "icon_traffic_cone",
  "icon_chat_bubble",
  "icon_check_box",
  "icon_gift",
  "icon_diamond",
  "icon_star",
  "icon_review",
];

describe("codiconOf (011 T004)", () => {
  it("maps the fixed set of type icon ids to a codicon", () => {
    for (const id of FIXED_SET)
      expect(codiconOf(id), id).not.toBe(UNKNOWN_CODICON);
    expect(codiconOf("icon_insect")).toBe("bug");
  });

  it("an unknown or missing id gives issues", () => {
    expect(codiconOf("icon_nothing")).toBe("issues");
    expect(codiconOf(undefined)).toBe("issues");
    expect(codiconOf("")).toBe("issues");
    expect(codiconOf("constructor")).toBe("issues");
  });

  it.each(["basic", "agile", "scrum", "cmmi"] as const)(
    "every type of %s resolves from its icon id alone",
    (slug) => {
      expect(PROJECT_SLUGS).toContain(slug);
      const { value } = loadFixture<{
        value: { name: string; icon?: string }[];
      }>(`${slug}/process-workitemtypes.json`);
      expect(value.length).toBeGreaterThan(0);
      for (const t of value)
        expect(codiconOf(t.icon), `${slug}/${t.name}`).not.toBe(
          UNKNOWN_CODICON,
        );
    },
  );
});
