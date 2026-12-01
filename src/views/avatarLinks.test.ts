import { describe, expect, it, vi } from "vitest";
import type { AvatarsHostMessage } from "../webview/avatarMessages";
import type { PersonHostMessage } from "../webview/personMessages";
import type { AvatarChannelStore } from "./avatarChannel";
import { AvatarLinks } from "./avatarLinks";

function rig() {
  const photos = new Map<string, string>([["aad.one", "data:image/png;base64,AA"]]);
  const want = vi.fn();
  const state = { enabled: true };
  const store: AvatarChannelStore = {
    get enabled() {
      return state.enabled;
    },
    want,
    photos: () => photos,
    onDidChange: () => ({ dispose: () => undefined }),
    onDidReset: () => ({ dispose: () => undefined }),
  };
  let me: string | undefined;
  const links = new AvatarLinks({ store, me: () => me });
  const pages = [0, 1].map(() => {
    const posts: (AvatarsHostMessage | PersonHostMessage)[] = [];
    let visible = true;
    const link = links.create(
      (m) => void posts.push(m),
      () => visible,
    );
    return { link, posts, hide: () => (visible = false), show: () => (visible = true) };
  });
  return { links, pages, want, state, setMe: (k: string | undefined) => (me = k) };
}

describe("AvatarLinks (016 T016)", () => {
  it("answers avatarsWanted first and does not pass it on; ready is passed on after a full", () => {
    const { pages, want } = rig();
    const p = pages[0]!;
    expect(p.link.intercept({ type: "ready" })).toBe(false);
    expect(p.posts).toEqual([{ type: "avatars", enabled: true, photos: {}, full: true }]);
    expect(p.link.intercept({ type: "avatarsWanted", keys: ["aad.one"] })).toBe(true);
    expect(want).toHaveBeenCalledWith(["aad.one"]);
    expect(p.posts.at(-1)).toMatchObject({ photos: { "aad.one": "data:image/png;base64,AA" } });
    expect(p.link.intercept({ type: "openDetails", id: 1 })).toBe(false);
    expect(p.link.intercept("junk")).toBe(false);
  });

  it("each page has its own channel: asked keys and posts are not shared", () => {
    const { pages } = rig();
    pages[0]!.link.intercept({ type: "avatarsWanted", keys: ["aad.one"] });
    expect(pages[1]!.posts).toEqual([]);
  });

  it("a hidden page's keys are ignored; shown posts a full again", () => {
    const { pages, want } = rig();
    const p = pages[0]!;
    p.hide();
    expect(p.link.intercept({ type: "avatarsWanted", keys: ["aad.one"] })).toBe(true);
    expect(want).not.toHaveBeenCalled();
    p.show();
    p.link.shown();
    expect(p.posts.at(-1)).toMatchObject({ full: true });
  });

  it("meChanged posts the key to every visible page, once the key is known", () => {
    const { pages, links, setMe } = rig();
    setMe("aad.me");
    links.meChanged();
    for (const p of pages) expect(p.posts.at(-1)).toMatchObject({ me: "aad.me", full: true });
  });

  it("a disposed link takes no more part", () => {
    const { pages, links, setMe } = rig();
    pages[0]!.link.dispose();
    expect(links.size).toBe(1);
    setMe("aad.me");
    links.meChanged();
    expect(pages[0]!.posts).toEqual([]);
  });

  it("a page hidden while photos went off gets the off state, with no photos, when shown", () => {
    const { pages, state } = rig();
    const p = pages[0]!;
    p.link.intercept({ type: "ready" });
    p.link.intercept({ type: "avatarsWanted", keys: ["aad.one"] });
    p.hide();
    state.enabled = false;
    p.posts.length = 0;
    p.show();
    p.link.shown();
    expect(p.posts).toEqual([{ type: "avatars", enabled: false, photos: {}, full: true }]);
  });
});

describe("AvatarLinks person messages (018 FR-011)", () => {
  it("answers personWanted and copyEmail on every page link, not passing them on", () => {
    const copied: string[] = [];
    const links = new AvatarLinks({
      store: {
        enabled: true,
        want: () => undefined,
        photos: () => new Map(),
        onDidChange: () => ({ dispose: () => undefined }),
        onDidReset: () => ({ dispose: () => undefined }),
      },
      me: () => undefined,
      person: {
        source: { uniqueName: () => undefined, teams: () => undefined, daysOff: () => undefined },
        copyEmail: (e) => copied.push(e),
      },
    });
    const posts: unknown[] = [];
    const link = links.create(
      (m) => void posts.push(m),
      () => true,
    );
    expect(link.intercept({ type: "personWanted", key: "k", name: "User 2" })).toBe(true);
    expect(posts).toEqual([{ type: "person", key: "k", card: { key: "k", name: "User 2" } }]);
    expect(link.intercept({ type: "copyEmail", email: "user2@example.org" })).toBe(true);
    expect(copied).toEqual(["user2@example.org"]);
  });
});
