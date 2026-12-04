import { describe, expect, it } from "vitest";
import { branchName, DEFAULT_NAME_TEMPLATE, refNameProblem, typeWord, validRefName } from "./name";

const item = { id: 16, title: "Store cards securely", type: "User Story", user: "Daniel Zegarra" };

describe("branchName (007 FR-004)", () => {
  it("the default template is the id and the title", () => {
    expect(branchName(DEFAULT_NAME_TEMPLATE, item)).toBe("16-store-cards-securely");
  });
  it("fills the four tokens, keeps the slashes of the template", () => {
    expect(branchName("{user}/{type}/{id}-{title}", item)).toBe(
      "daniel-zegarra/user-story/16-store-cards-securely",
    );
  });
  it("lower case, other characters to a dash, no leading, trailing or double dash", () => {
    expect(branchName("{title}", { ...item, title: "  [Fix]: Pay!! -- now?  " })).toBe(
      "fix-pay-now",
    );
  });
  it("drops accents and anything that is not a letter or a digit", () => {
    expect(branchName("{title}", { ...item, title: "Añadir pagos – ñandú 日本" })).toBe(
      "anadir-pagos-nandu",
    );
  });
  it("at most 50 characters, never ending in a dash or a slash", () => {
    const name = branchName("{id}-{title}", { ...item, title: "a ".repeat(60) });
    expect(name.length).toBeLessThanOrEqual(50);
    expect(name).not.toMatch(/[-/]$/);
    const cut = branchName("feature/{title}", { ...item, title: "x".repeat(41) + " yz" });
    expect(cut.length).toBeLessThanOrEqual(50);
    expect(cut).not.toMatch(/[-/]$/);
  });
  it("an empty title leaves no dangling dash", () => {
    expect(branchName("{id}-{title}", { ...item, title: "???" })).toBe("16");
  });
  it("a template without tokens is kept as it is", () => {
    expect(branchName("work/{id}", item)).toBe("work/16");
  });
});

describe("typeNames and list values (025 FR-015, FR-016)", () => {
  // Ported from OLD branchTypeFor / buildBranchName: the mapping and the folders are settings now.
  const typeNames = { Bug: "bugfix" };
  it("maps the item type to the branch word, an unmapped type keeps its own name", () => {
    expect(typeWord("Bug", typeNames)).toBe("bugfix");
    expect(typeWord("User Story", typeNames)).toBe("user-story");
    expect(typeWord("Bug", { Bug: " " })).toBe("bug");
  });
  it("builds names from a template with list values, slugged", () => {
    expect(
      branchName(
        "{type}/{module}/{id}-{title}",
        { ...item, id: 1234, title: "Bug fix name", type: "Bug" },
        { typeNames, values: { module: "FUI Users" } },
      ),
    ).toBe("bugfix/fui-users/1234-bug-fix-name");
  });
  it("a token with no value stays as written; the four tokens win over a list value", () => {
    expect(branchName("{module}/{id}", item)).toBe("{module}/16");
    expect(branchName("{id}", item, { values: { id: "x" } })).toBe("16");
  });
  it("no option, no change", () => {
    expect(branchName("{type}/{id}", item, {})).toBe("user-story/16");
  });
});

describe("validRefName (git check-ref-format rules)", () => {
  it.each(["16-store-cards", "feature/16-pay", "a", "release/1.2.3", "Feature/Upper", "with@at"])(
    "accepts %s",
    (n) => expect(validRefName(n)).toBe(true),
  );

  it.each([
    "",
    "a..b",
    "a b",
    "a~b",
    "a^b",
    "a:b",
    "a?b",
    "a*b",
    "a[b",
    "a\\b",
    "a\tb",
    "a\u007fb",
    "a@{b",
    "-lead",
    "/lead",
    "trail.",
    "trail/",
    "x.lock",
    "a/b.lock/c",
    "a//b",
    "a/.hidden",
    "@",
    "HEAD@{1}",
  ])("rejects %j", (n) => expect(validRefName(n)).toBe(false));

  it("says why", () => {
    expect(refNameProblem("a b")).toMatch(/space/i);
    expect(refNameProblem("a..b")).toMatch(/\.\./);
    expect(refNameProblem("ok")).toBeUndefined();
  });
});
