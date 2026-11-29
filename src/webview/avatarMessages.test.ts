import { describe, expect, it } from "vitest";
import { MAX_AVATAR_KEYS, parseAvatarKeys, parseAvatarsWanted } from "./avatarMessages";
import { parseDetailsMessage } from "./detailsProtocol";
import { isPageMessage } from "./protocol";
import { parseTimelineMessage } from "./timelineProtocol";

const key = (i: number) => `aad.key${i}`;
const keys = (n: number) => Array.from({ length: n }, (_, i) => key(i));

describe("avatarsWanted (016 T010)", () => {
  it("limits to 200 keys", () => {
    expect(MAX_AVATAR_KEYS).toBe(200);
    expect(parseAvatarKeys(keys(200))).toHaveLength(200);
    expect(parseAvatarKeys(keys(201))).toBeUndefined();
    expect(parseAvatarKeys([])).toEqual([]);
  });

  it("rejects a bad key, a non-string and a non-list", () => {
    for (const bad of [["nope"], [1], [null], ["aad.ok", "a b"], "aad.x", undefined, {}])
      expect(parseAvatarKeys(bad), JSON.stringify(bad)).toBeUndefined();
    expect(parseAvatarsWanted({ keys: ["aad.a_b-c"] })).toEqual({
      type: "avatarsWanted",
      keys: ["aad.a_b-c"],
    });
  });

  it("is accepted or rejected the same way by the three protocols", () => {
    const good = { type: "avatarsWanted", keys: ["aad.abc", "msa.def"] };
    expect(isPageMessage(good)).toBe(true);
    expect(parseDetailsMessage(good)).toEqual(good);
    expect(parseTimelineMessage(good)).toEqual(good);
    for (const bad of [
      { type: "avatarsWanted" },
      { type: "avatarsWanted", keys: ["x"] },
      { type: "avatarsWanted", keys: keys(201) },
    ]) {
      expect(isPageMessage(bad)).toBe(false);
      expect(parseDetailsMessage(bad)).toBeUndefined();
      expect(parseTimelineMessage(bad)).toBeUndefined();
    }
  });
});
