import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import { AvatarProvider, createAvatarStore } from "../../avatars.tsx";
import { personStore } from "../../persons.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { PersonCard } from "./PersonCard.tsx";

const posted: unknown[] = [];
let root: Root | undefined;
let host: HTMLDivElement | undefined;

beforeEach(() => {
  posted.length = 0;
  (globalThis as { __vscodeApi?: unknown }).__vscodeApi = {
    postMessage: (m: unknown) => posted.push(m),
    getState: () => undefined,
    setState: <T,>(s: T) => s,
  };
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.useRealTimers();
});

async function draw(el: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const store = createAvatarStore(() => undefined);
  await act(async () => root!.render(<AvatarProvider store={store}>{el}</AvatarProvider>));
  return host;
}

const card = () => document.querySelector<HTMLElement>('[aria-label$="person card"]');
const copy = () => document.querySelector<HTMLButtonElement>("button[aria-label*='mail']");

describe("PersonCard (018 US5 scenario 3)", () => {
  it("opens on hover of an avatar with the name and email, and copies the email", async () => {
    let clicks = 0;
    const h = await draw(
      <button type="button" onClick={() => clicks++}>
        <Avatar name="User 2" person="aad.u2" size="sm" />
      </button>,
    );
    const avatar = h.querySelector("[role=img]")!;
    await act(async () => {
      avatar.dispatchEvent(
        new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
      );
      avatar.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
      vi.advanceTimersByTime(600);
    });
    expect(card()).not.toBeNull();
    expect(posted).toContainEqual({ type: "personWanted", key: "aad.u2", name: "User 2" });
    await act(async () => {
      personStore().receive({
        type: "person",
        key: "aad.u2",
        card: { key: "aad.u2", name: "User 2", email: "user2@example.org", teams: ["Checkout"] },
      });
    });
    expect(card()?.textContent).toContain("user2@example.org");
    expect(card()?.textContent).toContain("Checkout");
    expect(copy()?.getAttribute("aria-label")).toBe("Copy email");

    await act(async () => {
      copy()!.click();
    });
    expect(posted).toContainEqual({ type: "copyEmail", email: "user2@example.org" });
    expect(copy()?.textContent).toBe("Copied");
    await act(async () => {
      vi.advanceTimersByTime(1900);
    });
    expect(copy()?.textContent).toBe("Copied");
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(copy()?.textContent).toBe("");
    expect(copy()?.getAttribute("aria-label")).toBe("Copy email");
    expect(clicks).toBe(0);
  });

  it("leaves out the lines it does not know: no email, no button, no placeholder", async () => {
    const h = await draw(<PersonCard card={{ name: "User 4" }} />);
    expect(h.textContent).toBe("U4User 4");
    expect(h.querySelector("button")).toBeNull();
  });

  it("says the vote and role of a reviewer on its pull request", async () => {
    const h = await draw(
      <PersonCard
        card={{
          name: "User 2",
          reviewer: { vote: "wait", required: true, text: "waits for the author · required" },
        }}
        pr={61}
      />,
    );
    expect(h.textContent).toContain("On PR 61");
    expect(h.textContent).toContain("waits for the author · required");
  });
});
