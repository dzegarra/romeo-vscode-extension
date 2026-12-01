import { describe, expect, it, vi } from "vitest";
import type { PersonHostMessage } from "../webview/personMessages";
import { PersonChannel, type PersonSource } from "./personChannel";

function setup(source: Partial<PersonSource> = {}, visible = true) {
  const posted: PersonHostMessage[] = [];
  const copied: string[] = [];
  const spies = {
    uniqueName: vi.fn((): string | undefined => "user2@example.org"),
    teams: vi.fn((): readonly string[] | undefined => ["Checkout"]),
    daysOff: vi.fn((): readonly string[] | undefined => ["2026-11-12", "2026-11-13"]),
  };
  const full: PersonSource = {
    uniqueName: () => spies.uniqueName(),
    teams: () => spies.teams(),
    daysOff: () => spies.daysOff(),
    ...source,
  };
  const channel = new PersonChannel({
    source: full,
    post: (m) => posted.push(m),
    isVisible: () => visible,
    copyEmail: (e) => copied.push(e),
  });
  return { channel, posted, copied, spies };
}

describe("PersonChannel (018 FR-011)", () => {
  it("answers personWanted from the held data", () => {
    const h = setup();
    expect(h.channel.handle({ type: "personWanted", key: "aad.u2", name: "User 2" })).toBe(true);
    expect(h.posted).toEqual([
      {
        type: "person",
        key: "aad.u2",
        card: {
          key: "aad.u2",
          name: "User 2",
          email: "user2@example.org",
          teams: ["Checkout"],
          daysOff: ["Thu 12 – Fri 13"],
        },
      },
    ]);
  });

  it("answers without teams and days off when they were not read", () => {
    const h = setup({
      teams: () => undefined,
      daysOff: () => undefined,
      uniqueName: () => undefined,
    });
    h.channel.handle({ type: "personWanted", key: "k", name: "User 3" });
    expect(h.posted[0]?.card).toEqual({ key: "k", name: "User 3" });
  });

  it("only asks the source, which reads from memory (one call each, no other effect)", () => {
    const h = setup();
    h.channel.handle({ type: "personWanted", key: "k", name: "User 2" });
    expect(h.spies.uniqueName).toHaveBeenCalledTimes(1);
    expect(h.spies.teams).toHaveBeenCalledTimes(1);
    expect(h.spies.daysOff).toHaveBeenCalledTimes(1);
  });

  it("ignores a bad message and a hidden view, but says it handled them", () => {
    const h = setup();
    expect(h.channel.handle({ type: "personWanted", key: "", name: "x" })).toBe(true);
    expect(h.posted).toEqual([]);
    const hidden = setup({}, false);
    expect(hidden.channel.handle({ type: "personWanted", key: "k", name: "n" })).toBe(true);
    expect(hidden.posted).toEqual([]);
    expect(h.channel.handle({ type: "other" })).toBe(false);
  });

  it("copies a valid email and ignores an invalid one", () => {
    const h = setup();
    expect(h.channel.handle({ type: "copyEmail", email: "user2@example.org" })).toBe(true);
    expect(h.channel.handle({ type: "copyEmail", email: "" })).toBe(true);
    expect(h.copied).toEqual(["user2@example.org"]);
  });
});
