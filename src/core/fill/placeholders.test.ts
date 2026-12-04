import { describe, expect, it } from "vitest";
import { commandLine, shellQuote, substitute, substituteArgs } from "./placeholders";

const values = { id: 42, type: "Bug", state: "It's done", referenceName: "Custom.FixVersion" };

describe("shellQuote", () => {
  it("POSIX", () => {
    expect(shellQuote("a b", "posix")).toBe("'a b'");
    expect(shellQuote("it's", "posix")).toBe(`'it'\\''s'`);
  });
  it("Windows", () => {
    expect(shellQuote("a b", "windows")).toBe('"a b"');
    expect(shellQuote('say "hi"', "windows")).toBe('"say ""hi"""');
  });
});

describe("commandLine", () => {
  it("quotes each value", () => {
    expect(commandLine("./v.sh {id} {state}", values, "posix")).toBe(`./v.sh '42' 'It'\\''s done'`);
    expect(commandLine("v.cmd {referenceName}", values, "windows")).toBe(
      'v.cmd "Custom.FixVersion"',
    );
  });
  it("leaves other braces alone", () => {
    expect(commandLine("echo {x} {id}", values, "posix")).toBe("echo {x} '42'");
  });
});

describe("substitute / substituteArgs", () => {
  it("substitutes unquoted", () => {
    expect(substitute("#{id} {type}", values)).toBe("#42 Bug");
  });
  it("walks args and keeps non-strings", () => {
    expect(substituteArgs(["{id}", 7, { a: ["{type}"] }, null], values)).toEqual([
      "42",
      7,
      { a: ["Bug"] },
      null,
    ]);
  });
});
