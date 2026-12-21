import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import { SyncDialog } from "../SyncDialog/SyncDialog.tsx";
import { SYNC_ROWS } from "../SyncDialog/syncFixtures.stories.ts";
import { SyncBar } from "./SyncBar.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const button = (name: string): HTMLButtonElement =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const click = (name: string) => act(async () => button(name).click());

describe("SyncBar", () => {
  it("counts the mismatches, shows them and syncs", async () => {
    const onSync = vi.fn();
    await render(<SyncBar items={SYNC_ROWS} onSync={onSync} />);
    expect(host!.textContent).toContain(
      "2 Features and 1 Epic have dates that don't match their PBIs.",
    );
    await click("Show them");
    expect(host!.textContent).toContain("Widgets and their long names");
    await click("Sync dates");
    expect(onSync).toHaveBeenCalled();
  });

  it("is empty when everything matches", async () => {
    await render(<SyncBar items={[]} />);
    expect(host!.firstChild).toBeNull();
  });

  it("while writing says where it is and cancels", async () => {
    const onCancel = vi.fn();
    await render(
      <SyncBar items={SYNC_ROWS} progress={{ done: 37, total: 180 }} onCancel={onCancel} />,
    );
    expect(host!.textContent).toContain("Writing 37 of 180…");
    await click("Cancel");
    expect(onCancel).toHaveBeenCalled();
  });

  it("says it was cancelled", async () => {
    await render(<SyncBar items={SYNC_ROWS} stopped={{ done: 37, total: 180 }} />);
    expect(host!.textContent).toContain("Cancelled after 37 of 180.");
  });
});

describe("SyncDialog", () => {
  it("counts, confirms and cancels", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    await render(<SyncDialog items={SYNC_ROWS} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(document.body.textContent).toContain("Writes 3 items");
    await click("Sync dates");
    expect(onConfirm).toHaveBeenCalled();
    await click("Cancel");
    expect(onCancel).toHaveBeenCalled();
  });

  it("says the list changed", async () => {
    await render(<SyncDialog items={SYNC_ROWS} changed />);
    expect(document.body.textContent).toContain("The list changed since you looked");
  });
});
