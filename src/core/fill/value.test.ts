import { describe, expect, it } from "vitest";
import {
  commandResult,
  fillValue,
  lastPublishedVersion,
  packageResult,
  pipelineResult,
  UNTRUSTED_NOTE,
  vscodeCommandResult,
} from "./value";

describe("lastPublishedVersion", () => {
  it("takes the last published version, not the highest one", () => {
    expect(
      lastPublishedVersion([
        { version: "2.0.0", publishDate: "2026-09-01T10:00:00Z", isLatest: true },
        { version: "1.9.4", publishDate: "2026-09-20T08:30:00Z" },
        { version: "1.9.3", publishDate: "2026-08-15T08:30:00Z" },
      ]),
    ).toBe("1.9.4");
  });

  it("skips deleted versions", () => {
    expect(
      lastPublishedVersion([
        { version: "1.9.5", publishDate: "2026-09-30T08:30:00Z", isDeleted: true },
        { version: "1.9.4", publishDate: "2026-09-20T08:30:00Z" },
      ]),
    ).toBe("1.9.4");
  });

  it("falls back to the latest version when there are no dates", () => {
    expect(lastPublishedVersion([{ version: "1.0.0" }, { version: "1.1.0", isLatest: true }])).toBe(
      "1.1.0",
    );
    expect(lastPublishedVersion([])).toBeUndefined();
  });
});

describe("fillValue", () => {
  it("appends the suffix once", () => {
    expect(fillValue("2026.10.3", "+")).toBe("2026.10.3+");
    expect(fillValue(" 2026.10.3+ ", "+")).toBe("2026.10.3+");
    expect(fillValue("2026.10.3", "")).toBe("2026.10.3");
  });
});

describe("notes", () => {
  it("package", () => {
    const src = { feed: "f", name: "n" };
    expect(packageResult(src, [{ version: "0.24.63" }], "+")).toMatchObject({ value: "0.24.63+" });
    expect(packageResult(src, [{ version: "1", isDeleted: true }], "+").value).toBeUndefined();
    expect(packageResult(src, undefined, "+").note).toContain('"f"');
  });
  it("pipeline", () => {
    const src = { pipeline: "CI", branch: "refs/heads/main" };
    const ok = pipelineResult(src, { buildNumber: "20261204.2" }, "");
    expect(ok.value).toBe("20261204.2");
    expect(ok.note).toContain("on main");
    expect(pipelineResult(src, {}, "").value).toBeUndefined();
    expect(pipelineResult(src, { unreadable: true }, "").note).toContain("Could not read");
  });
  it("command names what ran and the failure", () => {
    expect(commandResult("./v.sh", { kind: "ok", stdout: "\n 1.2 \nmore" }, "+")).toEqual({
      value: "1.2+",
      note: "From `./v.sh`",
    });
    expect(commandResult("x", { kind: "ok", stdout: " \n" }, "").value).toBeUndefined();
    expect(commandResult("x", { kind: "failed", stderr: "boom\nstack" }, "").note).toContain(
      "boom",
    );
    expect(commandResult("x", { kind: "timeout" }, "").note).toContain("timed out");
    expect(commandResult("x", { kind: "untrusted" }, "").note).toBe(UNTRUSTED_NOTE);
  });
  it("vscode command: string or number only", () => {
    expect(vscodeCommandResult("c", { kind: "ok", result: 42 }, "").value).toBe("42");
    expect(vscodeCommandResult("c", { kind: "ok", result: " v1 " }, "+").value).toBe("v1+");
    expect(vscodeCommandResult("c", { kind: "ok", result: { a: 1 } }, "").value).toBeUndefined();
    expect(vscodeCommandResult("c", { kind: "notRegistered" }, "").note).toContain(
      "not registered",
    );
    expect(vscodeCommandResult("c", { kind: "threw", message: "bad" }, "").note).toContain("bad");
    expect(vscodeCommandResult("c", { kind: "untrusted" }, "").note).toBe(UNTRUSTED_NOTE);
  });
});
