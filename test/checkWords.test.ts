import { describe, expect, it } from "vitest";
import {
  blankSignatures,
  findForbiddenLines,
  lineHasForbidden,
  parseList,
} from "../scripts/check-words.mjs";

const words = parseList("Zebra\nquokka, ");

describe("check-words", () => {
  it("parses newline and comma lists, lowercase, without empties", () => {
    expect(words).toEqual(["zebra", "quokka"]);
    expect(parseList(undefined)).toEqual([]);
  });

  it("matches substrings, case-insensitively", () => {
    expect(lineHasForbidden("a ZEBRAcrossing here", words)).toBe(true);
    expect(lineHasForbidden("nothing here", words)).toBe(false);
  });

  it("reports 1-based line numbers only", () => {
    expect(findForbiddenLines("ok\nthe quokka\nok\r\nzebra", words)).toEqual([2, 4]);
  });

  it("allows whole tokens, but not a longer token around them", () => {
    const allow = ["zebracrossing"];
    expect(lineHasForbidden("zebracrossing", words, allow)).toBe(false);
    expect(lineHasForbidden("zebracrossings", words, allow)).toBe(true);
    expect(lineHasForbidden("zebracrossing and zebra", words, allow)).toBe(true);
  });

  it("ignores long hex tokens and npm integrity values", () => {
    expect(lineHasForbidden("commit 0123456789abcdef0123zebra", words)).toBe(true);
    expect(lineHasForbidden("sha 0123cafe456789abcdef", ["cafe"])).toBe(false);
    expect(lineHasForbidden('"integrity": "sha512-xxzebraxx=="', words)).toBe(false);
  });

  it("ignores commit and tag signatures, keeping line numbers", () => {
    const commit = [
      "tree abc",
      "author zebra <z@x>",
      "gpgsig -----BEGIN PGP SIGNATURE-----",
      " xxZEBRAxx",
      " -----END PGP SIGNATURE-----",
      "",
      "quokka message",
    ].join("\n");
    expect(findForbiddenLines(blankSignatures(commit), words)).toEqual([2, 7]);
    const tag =
      "tagger a\n\nzebra note\n-----BEGIN PGP SIGNATURE-----\nquokka\n-----END PGP SIGNATURE-----";
    expect(findForbiddenLines(blankSignatures(tag), words)).toEqual([3]);
  });
});
