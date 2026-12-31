import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import "../../tokens.css";
import type { ChangeGroup, CopyKept } from "../../plannerProtocol.ts";
import { ChangeLogPanel } from "./ChangeLogPanel.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

const group = (state: ChangeGroup["state"], kept?: CopyKept, error?: string): ChangeGroup => ({
  id: "m1",
  at: 0,
  title: "Split Customer accounts into Release 9",
  state,
  ...(error === undefined ? {} : { error }),
  lines: [
    {
      id: 70210,
      field: "Created",
      old: "",
      new: "Customer accounts",
      rev: 1,
      created: { type: "Feature", from: 60100, ...(kept ? { kept } : {}) },
    },
  ],
});

const panel = () => document.querySelector('[role="dialog"]')?.textContent ?? "";

async function mount(g: ChangeGroup, opened: number[] = []) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const anchor = createRef<HTMLButtonElement>();
  await act(async () =>
    root!.render(
      <>
        <button ref={anchor} type="button">
          Changes
        </button>
        <ChangeLogPanel
          open
          anchor={anchor}
          subtitle="1 change"
          groups={[g]}
          onOpen={(id) => opened.push(id)}
        />
      </>,
    ),
  );
  await expect.poll(panel).toContain("Customer accounts");
}

const openLink = () =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === "Open #70210");

describe("ChangeLogPanel: created copies (041)", () => {
  it("shows the copy as created, with no link", async () => {
    await mount(group("applied"));
    expect(panel()).toContain("Created Feature: Customer accounts, split from #60100");
    expect(panel()).not.toContain("set to Removed");
    expect(openLink()).toBeUndefined();
  });

  it("says it was set to Removed once the group is undone", async () => {
    await mount(group("undone"));
    expect(panel()).toContain("split from #60100 · set to Removed");
  });

  it.each([
    ["children", "it has children"],
    ["changed", "it was changed since"],
    ["noRemovedState", "its type has no Removed state"],
  ] as const)("says once why a copy stays (%s) and opens it", async (kept, reason) => {
    const opened: number[] = [];
    await mount(group("partly", kept, `#70210 stays: ${reason}\n#60301 was changed since`), opened);
    expect(panel().split(reason)).toHaveLength(2);
    expect(panel()).toContain("#60301 was changed since");
    await act(async () => openLink()!.click());
    expect(opened).toEqual([70210]);
  });
});
