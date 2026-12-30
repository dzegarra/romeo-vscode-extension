import { describe, expect, it } from "vitest";
import { parseReleaseTarget, releaseMenuContext, releasePackageMenus } from "./releaseMenu";

const card = { id: 7, level: "card" as const, finished: false };

describe("Move to another release… context", () => {
  it("round-trips the card and needs editing and an unfinished item", () => {
    expect(parseReleaseTarget(releaseMenuContext(card, true))).toEqual({ id: 7, level: "card" });
    expect(parseReleaseTarget(releaseMenuContext({ ...card, level: "group" }, true))?.level).toBe(
      "group",
    );
    expect(parseReleaseTarget(releaseMenuContext(card, false))).toBeUndefined();
    expect(
      parseReleaseTarget(releaseMenuContext({ ...card, finished: true }, true)),
    ).toBeUndefined();
    expect(parseReleaseTarget({ plannerCard: true, planEditing: true })).toBeUndefined();
    expect(parseReleaseTarget(undefined)).toBeUndefined();
  });

  it("is a webview/context entry of the Release planner only, hidden from the palette", () => {
    const { context, palette } = releasePackageMenus();
    expect(context[0]?.when).toBe(
      "webviewId == 'romeo-azdo.planner' && plannerParent && planEditing && !plannerFinished",
    );
    expect(palette).toEqual([{ command: "romeo-azdo.planner.moveToRelease", when: "false" }]);
  });
});
