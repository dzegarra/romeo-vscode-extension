import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import { ActionBar } from "./ActionBar.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

async function mount(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
  // The menu renders in a portal on the body once open.
  await expect.poll(() => document.querySelector('[role="menu"]')).not.toBeNull();
}

const more = ["reload", "openWeb"] as ("reload" | "openWeb")[];

// The rows live in the menu's portal, so a server render can't see them (components.test.tsx).
describe("ActionBar (012) menus", () => {
  it("keeps the rest of the steps in the menu beside the primary one", async () => {
    await mount(
      <ActionBar
        actions={{ primary: { action: "openPullRequest", prId: 57 }, more }}
        defaultOpen="more"
      />,
    );
    expect(host!.textContent).toContain("Open PR !57");
    expect(document.querySelector('[role="menu"]')!.textContent).toContain("See in Azure DevOps");
  });

  it("gives the highlighted Checkout its menu", async () => {
    await mount(
      <ActionBar
        actions={{ checkout: { branch: "b", menu: ["deleteBranch"], primary: true }, more }}
        defaultOpen="checkout"
      />,
    );
    expect(host!.textContent).toContain("Checkout");
    expect(document.querySelector('[role="menu"]')!.textContent).toContain("Delete branch…");
  });
});
