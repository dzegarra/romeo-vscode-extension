import { describe, expect, it } from "vitest";
import type {
  PullRequestCardModel,
  PullRequestSectionModel,
  SidebarViewModel,
} from "../../webview/protocol";
import { buildTabs } from "./tabs";

const card = (n = 0) => ({ key: `pr${n}` }) as unknown as PullRequestCardModel;
const cards = (n: number) => Array.from({ length: n }, (_, i) => card(i));
const section = (n: number, extra: Partial<PullRequestSectionModel> = {}) => ({
  title: "x",
  cards: cards(n),
  ...extra,
});
const failed = { failed: "network" } as const;
const unknown = { unknown: true } as const;
type Section = NonNullable<SidebarViewModel["prs"]>["reviews"];
const tabs = (reviews: Section, mine: Section) =>
  buildTabs({ workCount: 0, prs: { reviews, mine } }).prs;

describe("buildTabs (010 T017, FR-003, FR-014; 020 count follows the PRs tab)", () => {
  it("Work counts the cards after filters, in words", () => {
    expect(buildTabs({ workCount: 7 }).work).toEqual({
      count: 7,
      highlight: false,
      label: "Work, 7 items",
    });
    expect(buildTabs({ workCount: 1 }).work.label).toBe("Work, 1 item");
  });

  it("before slice B: Now and PRs without a number", () => {
    const t = buildTabs({ workCount: 3 });
    expect(t.now).toEqual({ highlight: false, label: "Now" });
    expect(t.prs).toEqual({ highlight: false, label: "PRs" });
  });

  it("Now: the queue count, highlighted, in words", () => {
    expect(buildTabs({ workCount: 3, queueCount: 3 }).now).toEqual({
      count: 3,
      highlight: true,
      label: "Now, 3 need you",
    });
    expect(buildTabs({ workCount: 3, queueCount: 0 }).now).toEqual({
      count: 0,
      highlight: false,
      label: "Now, nothing needs you",
    });
  });

  it('PRs reads "reviews, reviewed, mine"; a 0 part is left out', () => {
    expect(tabs(section(2, { reviewed: cards(1) }), section(3))).toEqual({
      count: 6,
      reviews: 2,
      mine: 3,
      highlight: true,
      label: "PRs, 2 to review, 1 reviewed, 3 of yours",
    });
    expect(tabs(section(0), section(1))).toEqual({
      count: 1,
      mine: 1,
      highlight: false,
      label: "PRs, 1 of yours",
    });
  });

  it("reviewed PRs count when the box shows them, not when the period hides them", () => {
    const shown = tabs(section(0, { reviewed: cards(2) }), section(0));
    expect(shown).toMatchObject({ count: 2, label: "PRs, 2 reviewed", highlight: false });
    expect(tabs(section(0, { hiddenOptional: 1 }), section(0))).toEqual({
      count: 0,
      highlight: false,
      label: "PRs, nothing open",
    });
  });

  it("hidden drafts and completed PRs outside the period are not in the box, so not counted", () => {
    // 4 active, 2 drafts hidden, 3 completed outside the period: the box holds 2 active.
    expect(tabs(section(0), section(2, { hiddenDrafts: 2, hiddenCompleted: 3 }))).toMatchObject({
      count: 2,
      mine: 2,
    });
    // A completed PR within the period is in the box: counted.
    expect(tabs(section(0), section(3, { hiddenCompleted: 1 }))).toMatchObject({ mine: 3 });
  });

  it("optional reviews count only when shown (020 FR-005)", () => {
    expect(tabs(section(1, { hiddenOptional: 1 }), section(0))).toMatchObject({
      reviews: 1,
      label: "PRs, 1 to review",
    });
    expect(tabs(section(2), section(0))).toMatchObject({ reviews: 2 });
    expect(tabs(section(0, { hiddenOptional: 2 }), section(0))).toMatchObject({
      count: 0,
      highlight: false,
    });
  });

  it("a failed or unread section hides its part rather than showing 0 (FR-003)", () => {
    const t = tabs(failed, section(1));
    expect(t).toEqual({ count: 1, mine: 1, highlight: false, label: "PRs, 1 of yours" });
    expect(t).not.toHaveProperty("reviews");
    expect(tabs(unknown, section(2))).toMatchObject({ count: 2 });
    expect(tabs(failed, failed)).toEqual({ highlight: false, label: "PRs" });
    expect(tabs(unknown, unknown)).toEqual({ highlight: false, label: "PRs" });
  });

  it("nothing open: PRs says so in words, with a 0 count", () => {
    expect(tabs(section(0), section(0))).toEqual({
      count: 0,
      highlight: false,
      label: "PRs, nothing open",
    });
  });
});
