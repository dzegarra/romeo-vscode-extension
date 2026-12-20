import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import "../../tokens.css";
import "../../tailwind.css";
import { PR_ABBREV, refAbbrev } from "../../../core/cards/refAbbrev.ts";
import { RefBadge } from "./RefBadge.tsx";

// 021 US1 scenario 3: the abbreviation sits between the icon and the id.

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});

async function draw(node: React.ReactNode) {
  host = document.createElement("div");
  host.style.width = "300px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
  return host.firstElementChild as HTMLElement;
}

const type = { name: "Product Backlog Item", color: "#2b88d8", icon: "icon_clipboard" };

it("a Product Backlog Item reads PBI 123 after the icon, the type name in the tooltip", async () => {
  const badge = await draw(
    <RefBadge kind="item" id={123} type={type} abbrev={refAbbrev(type.name)} />,
  );
  const parts = Array.from(badge.children).map((c) => c.textContent);
  expect(parts.slice(1)).toEqual(["PBI", "123"]);
  expect(badge.firstElementChild?.querySelector("svg")).not.toBeNull();
  expect(badge.title).toContain("Product Backlog Item");
});

it("a pull request reads PR 45", async () => {
  const badge = await draw(<RefBadge kind="pr" id={45} state="active" abbrev={PR_ABBREV} />);
  expect(
    Array.from(badge.children)
      .map((c) => c.textContent)
      .slice(1),
  ).toEqual(["PR", "45"]);
  expect(badge.title).toContain("Pull request");
});

it("without abbrev the badge is icon and id only", async () => {
  const badge = await draw(<RefBadge kind="item" id={123} type={type} />);
  expect(badge.children).toHaveLength(2);
});
