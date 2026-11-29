import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allFixtureFiles, FIXTURES_DIR } from "./index";

// Fixtures are committed: they must not contain anyone's e-mail, name or organization
// (constitution VII). The recorder replaces them; this test proves it did.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ALLOWED_EMAIL = /@example\.test$/;
const FORBIDDEN = [/dzegarra/i, /zegarra/i, /\bdaniel\b/i];

describe("fixtures", () => {
  const files = allFixtureFiles();

  it("exist", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s contains no e-mail address, owner name or organization name", (file) => {
    const text = readFileSync(join(FIXTURES_DIR, file), "utf8");
    const emails = (text.match(EMAIL) ?? []).filter((e) => !ALLOWED_EMAIL.test(e));
    expect(emails).toEqual([]);
    for (const word of FORBIDDEN) expect(text).not.toMatch(word);
  });
});
