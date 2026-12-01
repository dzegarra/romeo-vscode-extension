import { describe, expect, it } from "vitest";
import { dayOffRanges, personCard } from "./person";

describe("personCard (018 FR-011)", () => {
  it("has the name and key alone when nothing else is known", () => {
    expect(personCard({ key: "aad.u2", name: "User 2" })).toEqual({
      key: "aad.u2",
      name: "User 2",
    });
  });

  it("shows the email only when the sign-in name looks like one", () => {
    expect(personCard({ key: "k", name: "User 2", uniqueName: "user2@example.org" }).email).toBe(
      "user2@example.org",
    );
    expect(personCard({ key: "k", name: "User 2", uniqueName: "user2" }).email).toBeUndefined();
    expect(personCard({ key: "k", name: "User 2", uniqueName: "a b@c" })).not.toHaveProperty(
      "email",
    );
    expect(personCard({ key: "k", name: "User 2", uniqueName: "" })).not.toHaveProperty("email");
  });

  it("leaves out empty teams and days off, keeps the ones given", () => {
    expect(personCard({ key: "k", name: "U", teams: [], daysOff: [] })).toEqual({
      key: "k",
      name: "U",
    });
    const c = personCard({
      key: "k",
      name: "U",
      teams: ["Checkout"],
      daysOff: ["2026-11-12", "2026-11-13"],
    });
    expect(c.teams).toEqual(["Checkout"]);
    expect(c.daysOff).toEqual(["Thu 12 – Fri 13"]);
  });

  it("tells the reviewer part with the vote words and the role", () => {
    const r = (vote: number, required: boolean, you = false) =>
      personCard({ key: "k", name: "U", reviewer: { vote, required, you } }).reviewer;
    expect(r(-5, true)).toEqual({
      vote: "wait",
      required: true,
      text: "waits for the author · required",
    });
    expect(r(0, false)?.text).toBe("has not voted · optional");
    expect(r(0, true, true)?.text).toBe("have not voted · required");
    expect(r(10, false)?.text).toBe("approved · optional");
  });
});

describe("dayOffRanges", () => {
  it("joins consecutive days, over a weekend too", () => {
    expect(dayOffRanges(["2026-11-12"])).toEqual(["Thu 12"]);
    expect(dayOffRanges(["2026-11-13", "2026-11-16"])).toEqual(["Fri 13 – Mon 16"]);
    expect(dayOffRanges(["2026-11-12", "2026-11-18", "2026-11-19"])).toEqual([
      "Thu 12",
      "Wed 18 – Thu 19",
    ]);
  });
  it("sorts, drops repeats and bad dates", () => {
    expect(dayOffRanges(["2026-11-13", "nope", "2026-11-12", "2026-11-12"])).toEqual([
      "Thu 12 – Fri 13",
    ]);
    expect(dayOffRanges([])).toEqual([]);
  });
});
