import { describe, expect, it } from "vitest";
import type { ChangeLine } from "../../webview/plannerProtocol";
import {
  failGroup,
  groupsFor,
  LOG_DAYS,
  newGroup,
  pruneLog,
  recordGroup,
  releaseKey,
  withLine,
} from "./changes";

const DAY = 86_400_000;
const line = (id: number): ChangeLine => ({
  id,
  field: "System.IterationPath",
  old: "a",
  new: "b",
  rev: 2,
});

describe("changes", () => {
  it("keys a release by node path or range", () => {
    expect(releaseKey({ path: "P\\Rel 1" })).toBe("P\\Rel 1");
    expect(releaseKey({ start: "2026-01-05", end: "2026-03-27" })).toBe(
      "range:2026-01-05..2026-03-27",
    );
  });

  it("failing after a line makes the group partly; before, not", () => {
    const g = newGroup("g", 0, "Move");
    expect(failGroup(g, "boom").state).toBe("applied");
    const partly = failGroup(withLine(g, line(1)), "boom");
    expect(partly).toMatchObject({ state: "partly", error: "boom" });
  });

  it("records per release, replaces by id, newest first", () => {
    const now = 10 * DAY;
    let log = recordGroup({}, "k", withLine(newGroup("a", 1 * DAY, "A"), line(1)), now);
    log = recordGroup(log, "k", withLine(newGroup("b", 2 * DAY, "B"), line(2)), now);
    log = recordGroup(log, "other", withLine(newGroup("c", 3 * DAY, "C"), line(3)), now);
    expect(groupsFor(log, "k", now).map((g) => g.id)).toEqual(["b", "a"]);
    const again = recordGroup(log, "k", { ...log.k![1]!, title: "A2" }, now);
    expect(again.k!.find((g) => g.id === "a")!.title).toBe("A2");
    expect(again.k).toHaveLength(2);
  });

  it("prunes groups older than 30 days and empty ones", () => {
    const now = 100 * DAY;
    const old = withLine(newGroup("old", now - (LOG_DAYS + 1) * DAY, "Old"), line(1));
    const fresh = withLine(newGroup("fresh", now - (LOG_DAYS - 1) * DAY, "Fresh"), line(2));
    const empty = newGroup("empty", now, "Empty");
    const log = pruneLog({ k: [old, fresh, empty], gone: [old] }, now);
    expect(log).toEqual({ k: [fresh] });
  });
});
