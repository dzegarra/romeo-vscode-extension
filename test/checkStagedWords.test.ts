import { describe, expect, it } from "vitest";
import {
  commitMessageText,
  findForbiddenInText,
  formatReport,
} from "../scripts/check-staged-words.mjs";

const words = ["zebra", "quokka"];

describe("check-staged-words", () => {
  it("names the words found on each line", () => {
    expect(findForbiddenInText("ok\n  a Zebra and a quokka\r\nzebra", words)).toEqual([
      { line: 2, words: ["zebra", "quokka"], text: "a Zebra and a quokka" },
      { line: 3, words: ["zebra"], text: "zebra" },
    ]);
  });

  it("honours the allow list", () => {
    expect(findForbiddenInText("zebracrossing", words, ["zebracrossing"])).toEqual([]);
  });

  it("drops comment lines and everything below the scissors from a message", () => {
    const raw =
      "Fix zebra\n# zebra in a comment\nbody\n# ------------------------ >8 ------------------------\nquokka diff";
    expect(commitMessageText(raw)).toBe("Fix zebra\nbody");
  });

  it("reports nothing when there is nothing", () => {
    expect(formatReport([])).toBe("");
  });

  it("lists words, places, lines and the fixes that apply", () => {
    const report = formatReport([
      { kind: "file", place: "src/a.ts", line: 3, words: ["zebra"], text: "const zebra = 1;" },
      { kind: "path", place: "src/quokka.ts", words: ["quokka"], text: "src/quokka.ts" },
    ]);
    expect(report).toContain("Commit rejected");
    expect(report).toContain("Words found: quokka, zebra");
    expect(report).toContain("  src/a.ts\n    line 3 [zebra]: const zebra = 1;");
    expect(report).toContain("  src/quokka.ts\n    file name contains [quokka]");
    expect(report).toContain("git add <file>");
    expect(report).toContain("git mv");
    expect(report).not.toContain("COMMIT_EDITMSG");
  });

  it("puts a file's name and its lines under one heading", () => {
    const report = formatReport([
      { kind: "path", place: "zebra.ts", words: ["zebra"], text: "zebra.ts" },
      { kind: "file", place: "zebra.ts", line: 1, words: ["zebra"], text: "zebra" },
    ]);
    expect(report).toContain(
      "  zebra.ts\n    file name contains [zebra]\n    line 1 [zebra]: zebra\n",
    );
  });

  it("tells how to reword a message", () => {
    const report = formatReport([
      { kind: "message", place: "", line: 1, words: ["zebra"], text: "Fix zebra" },
    ]);
    expect(report).toContain("  Commit message\n    line 1 [zebra]: Fix zebra");
    expect(report).toContain("COMMIT_EDITMSG");
  });
});
