import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_AVATAR_KEYS, type AvatarsWantedMessage } from "./avatarMessages";
import { AvatarProvider, createAvatarStore, useMyKey, usePhoto } from "./avatars.tsx";

const PNG = "data:image/png;base64,AAAA";
const A = "aad.AAA";
const B = "aad.BBB";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

const tick = () =>
  act(async () => {
    await Promise.resolve();
  });

function setup() {
  const sent: AvatarsWantedMessage[] = [];
  const store = createAvatarStore((m) => sent.push(m));
  const renders: Record<string, number> = {};
  function Person({ k }: { k: string }) {
    const photo = usePhoto(k);
    const n = useRef(0);
    renders[k] = ++n.current;
    return <span data-k={k}>{photo ?? "initials"}</span>;
  }
  function Me() {
    return <b data-me="">{useMyKey() ?? "none"}</b>;
  }
  const draw = async (keys: string[]) => {
    host ??= document.body.appendChild(document.createElement("div"));
    root ??= createRoot(host);
    await act(async () =>
      root!.render(
        <AvatarProvider store={store}>
          <Me />
          {keys.map((k, i) => (
            <Person key={`${k}${i}`} k={k} />
          ))}
        </AvatarProvider>,
      ),
    );
  };
  const text = (k: string) => host!.querySelector(`[data-k="${k}"]`)?.textContent;
  return { sent, store, renders, draw, text };
}

describe("AvatarProvider", () => {
  it("posts the keys drawn together once, and a key once", async () => {
    const t = setup();
    await t.draw([A, B, A]);
    await tick();
    expect(t.sent).toEqual([{ type: "avatarsWanted", keys: [A, B] }]);
    await t.draw([A, B]);
    await t.draw([A, B, "aad.CCC"]);
    await tick();
    expect(t.sent.slice(1)).toEqual([{ type: "avatarsWanted", keys: ["aad.CCC"] }]);
  });

  it("splits long lists", async () => {
    const t = setup();
    await t.draw(Array.from({ length: MAX_AVATAR_KEYS + 1 }, (_, i) => `aad.K${i}`));
    await tick();
    expect(t.sent.map((m) => m.keys.length)).toEqual([MAX_AVATAR_KEYS, 1]);
  });

  it("re-renders only the person whose photo arrived", async () => {
    const t = setup();
    await t.draw([A, B]);
    const before = t.renders[B];
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: true, photos: { [A]: PNG } });
    });
    expect(t.text(A)).toBe(PNG);
    expect(t.text(B)).toBe("initials");
    expect(t.renders[B]).toBe(before);
  });

  it("rejects values that are not images, and removes on null", async () => {
    const t = setup();
    await t.draw([A, B]);
    await act(async () => {
      t.store.receive({
        type: "avatars",
        enabled: true,
        photos: { [A]: PNG, [B]: "data:text/html;base64,AA" },
      });
    });
    expect(t.text(B)).toBe("initials");
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: true, photos: { [A]: null } });
    });
    expect(t.text(A)).toBe("initials");
  });

  it("full replaces the map, posts every key drawn again and clears me; merge keeps me", async () => {
    const t = setup();
    await t.draw([A, B]);
    await tick();
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: true, me: A, photos: { [A]: PNG }, full: true });
    });
    await tick();
    expect(host!.querySelector("[data-me]")?.textContent).toBe(A);
    expect(t.sent).toHaveLength(2);
    expect(t.sent[1]).toEqual({ type: "avatarsWanted", keys: [A, B] });
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: true, photos: { [B]: PNG } });
    });
    expect(host!.querySelector("[data-me]")?.textContent).toBe(A);
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: true, photos: {}, full: true });
    });
    expect(host!.querySelector("[data-me]")?.textContent).toBe("none");
    expect(t.text(A)).toBe("initials");
    expect(t.text(B)).toBe("initials");
  });

  it("shows no photo when disabled", async () => {
    const t = setup();
    await t.draw([A]);
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: true, photos: { [A]: PNG } });
    });
    await act(async () => {
      t.store.receive({ type: "avatars", enabled: false, photos: {}, full: true });
    });
    expect(t.text(A)).toBe("initials");
  });

  it("works without a provider", async () => {
    function Bare() {
      return <i>{`${usePhoto(A)}|${useMyKey()}`}</i>;
    }
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root!.render(<Bare />));
    expect(host.textContent).toBe("undefined|undefined");
  });
});
