import { describe, expect, it, vi } from "vitest";
import type { AvatarsHostMessage } from "../webview/avatarMessages";
import { AvatarChannel, type AvatarChannelStore } from "./avatarChannel";

const A = "aad.AAAA";
const B = "aad.BBBB";
const PHOTO = "data:image/png;base64,AAAA";

function setup() {
  const memory = new Map<string, string>();
  const changeListeners = new Set<(k: readonly string[]) => void>();
  const resetListeners = new Set<() => void>();
  const state = { enabled: true, visible: true, me: undefined as string | undefined };
  const want = vi.fn();
  const store: AvatarChannelStore = {
    get enabled() {
      return state.enabled;
    },
    want,
    photos: () => memory,
    onDidChange: (l) => (changeListeners.add(l), { dispose: () => changeListeners.delete(l) }),
    onDidReset: (l) => (resetListeners.add(l), { dispose: () => resetListeners.delete(l) }),
  };
  const posts: AvatarsHostMessage[] = [];
  const channel = new AvatarChannel({
    store,
    post: (m) => posts.push(m),
    isVisible: () => state.visible,
    me: () => state.me,
  });
  return {
    channel,
    memory,
    state,
    want,
    posts,
    change: (keys: string[]) => changeListeners.forEach((l) => l(keys)),
    reset: () => resetListeners.forEach((l) => l()),
  };
}
const wanted = (keys: string[]) => ({ type: "avatarsWanted", keys });

describe("AvatarChannel", () => {
  it("asks the store for the keys of a visible view and ignores other messages", () => {
    const t = setup();
    expect(t.channel.handle({ type: "other" })).toBe(false);
    expect(t.channel.handle(wanted([A, B]))).toBe(true);
    expect(t.want).toHaveBeenCalledWith([A, B]);
  });

  it("ignores bad keys and too many keys", () => {
    const t = setup();
    t.channel.handle(wanted(["not a key"]));
    t.channel.handle(wanted(Array.from({ length: 201 }, (_, i) => `aad.K${i}`)));
    expect(t.want).not.toHaveBeenCalled();
  });

  it("a key posted while hidden is read once shown (the page posts it again)", () => {
    const t = setup();
    t.state.visible = false;
    t.channel.handle(wanted([A]));
    expect(t.want).not.toHaveBeenCalled();
    t.state.visible = true;
    t.channel.shown();
    expect(t.posts.at(-1)).toMatchObject({ full: true });
    t.channel.handle(wanted([A]));
    expect(t.want).toHaveBeenCalledWith([A]);
  });

  it("posts changed entries of the keys this page asked for, null for no photo", () => {
    const t = setup();
    t.channel.handle(wanted([A]));
    t.memory.set(A, PHOTO);
    t.memory.set(B, PHOTO);
    t.change([A, B]);
    expect(t.posts.at(-1)).toEqual({ type: "avatars", enabled: true, photos: { [A]: PHOTO } });
    t.memory.delete(A);
    t.change([A]);
    expect(t.posts.at(-1)).toEqual({ type: "avatars", enabled: true, photos: { [A]: null } });
  });

  it("posts nothing for keys it did not ask or while hidden", () => {
    const t = setup();
    t.memory.set(B, PHOTO);
    t.change([B]);
    t.channel.handle(wanted([A]));
    t.state.visible = false;
    t.memory.set(A, PHOTO);
    t.change([A]);
    expect(t.posts).toEqual([]);
  });

  it("gives at once what the memory already has", () => {
    const t = setup();
    t.memory.set(A, PHOTO);
    t.channel.handle(wanted([A, B]));
    expect(t.posts).toEqual([{ type: "avatars", enabled: true, photos: { [A]: PHOTO } }]);
  });

  it("ready posts full with me and the photos asked", () => {
    const t = setup();
    t.state.me = A;
    t.channel.ready();
    expect(t.posts).toEqual([{ type: "avatars", enabled: true, me: A, photos: {}, full: true }]);
  });

  it("shown posts full with the photos the page asked for, not the whole memory", () => {
    const t = setup();
    t.channel.handle(wanted([A]));
    t.memory.set(A, PHOTO);
    t.memory.set(B, PHOTO);
    t.posts.length = 0;
    t.channel.shown();
    expect(t.posts).toEqual([
      { type: "avatars", enabled: true, photos: { [A]: PHOTO }, full: true },
    ]);
  });

  it("a reset (organization switch, clear) empties the page's map", () => {
    const t = setup();
    t.channel.handle(wanted([A]));
    t.memory.set(A, PHOTO);
    t.memory.clear();
    t.reset();
    expect(t.posts.at(-1)).toEqual({ type: "avatars", enabled: true, photos: {}, full: true });
  });

  it("a disabled store posts enabled false with empty photos", () => {
    const t = setup();
    t.channel.handle(wanted([A]));
    t.memory.set(A, PHOTO);
    t.state.enabled = false;
    t.reset();
    expect(t.posts.at(-1)).toEqual({ type: "avatars", enabled: false, photos: {}, full: true });
  });

  it("a reset while hidden posts nothing; shown posts it", () => {
    const t = setup();
    t.state.visible = false;
    t.reset();
    expect(t.posts).toEqual([]);
    t.state.visible = true;
    t.channel.shown();
    expect(t.posts).toHaveLength(1);
  });

  it("dispose stops the messages", () => {
    const t = setup();
    t.channel.dispose();
    t.reset();
    expect(t.posts).toEqual([]);
  });
});
