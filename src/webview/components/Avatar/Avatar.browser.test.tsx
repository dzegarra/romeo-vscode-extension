import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import { AvatarProvider, createAvatarStore } from "../../avatars.tsx";
import { Avatar } from "./Avatar.tsx";
import { AvatarFace } from "./AvatarFace.tsx";

const PNG = "data:image/png;base64,AAAA";
const PNG2 = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

async function draw(store: ReturnType<typeof createAvatarStore>, el: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<AvatarProvider store={store}>{el}</AvatarProvider>));
  return host;
}

describe("Avatar photo", () => {
  it("draws the photo over the initials, in the same box, with the name unchanged", async () => {
    const store = createAvatarStore(() => undefined);
    store.receive({
      type: "avatars",
      full: true,
      me: "me-key",
      photos: { k2: PNG, "me-key": PNG },
    });
    const h = await draw(
      store,
      <>
        <Avatar name="User 2" person="k2" />
        <Avatar name="You" />
      </>,
    );
    const imgs = h.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    expect(imgs[0]?.getAttribute("alt")).toBe("");
    const roots = h.querySelectorAll("[role=img]");
    expect(roots[0]?.getAttribute("aria-label")).toBe("Assigned to User 2");
    expect(roots[0]?.getAttribute("title")).toBeNull();
    expect(roots[0]?.textContent).toBe("U2");
    expect(roots[1]?.getAttribute("aria-label")).toBe("Assigned to you");
  });

  it("keeps the initials without a photo, and for an unassigned person", async () => {
    const store = createAvatarStore(() => undefined);
    store.receive({ type: "avatars", full: true, photos: { k2: PNG } });
    const h = await draw(
      store,
      <>
        <Avatar name="User 3" person="other" />
        <Avatar person="k2" />
      </>,
    );
    expect(h.querySelector("img")).toBeNull();
  });

  it("hides a failed image, keeps the initials and tries a later, different photo again", async () => {
    const store = createAvatarStore(() => undefined);
    store.receive({ type: "avatars", full: true, photos: { k2: PNG } });
    const h = await draw(store, <Avatar name="User 2" person="k2" />);
    // PNG is not a valid image: the kit marks it failed and hides it; the initials stay.
    await vi.waitFor(() => expect(h.querySelector("img")?.hasAttribute("data-error")).toBe(true));
    expect(h.textContent).toBe("U2");
    await act(async () => void store.receive({ type: "avatars", photos: { k2: PNG2 } }));
    expect(h.querySelector("img")?.getAttribute("src")).toBe(PNG2);
  });
});

describe("Avatar lg", () => {
  it("draws the photo and the initials at 44 px", async () => {
    const store = createAvatarStore(() => undefined);
    store.receive({ type: "avatars", full: true, photos: { k2: PNG } });
    const h = await draw(
      store,
      <>
        <AvatarFace name="User 2" person="k2" size="lg" />
        <AvatarFace name="User 3" size="lg" />
      </>,
    );
    const roots = h.querySelectorAll<HTMLElement>("[role=img]");
    expect(roots[0]?.getBoundingClientRect().width).toBe(44);
    expect(roots[0]?.querySelector("img")).not.toBeNull();
    expect(roots[1]?.textContent).toBe("U3");
    expect(roots[1]?.getBoundingClientRect().height).toBe(44);
  });
});
