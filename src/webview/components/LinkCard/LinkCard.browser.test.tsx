// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../tokens.css";
import type { KindOffer } from "../../../core/planner/linkEdits.ts";
import { endTooltip, LinkCard } from "./LinkCard.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});
async function draw(el: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(el));
  return host;
}
const offers: KindOffer[] = [
  { link: { kind: "dependency", first: 10, then: 11 }, late: true },
  { link: { kind: "dependency", first: 11, then: 10 }, off: "cycle" },
  { link: { kind: "related", a: 10, b: 11 } },
  { link: { kind: "duplicate", duplicate: 10, of: 11 }, off: "already" },
  { link: { kind: "duplicate", duplicate: 11, of: 10 } },
];
const btn = (h: HTMLElement, text: string) =>
  [...h.querySelectorAll("button")].find((b) => b.textContent === text)!;

describe("LinkCard (034 FR-003)", () => {
  it("chooses a kind, marks late, disables an off kind with its reason", async () => {
    const onChoose = vi.fn();
    const onCancel = vi.fn();
    const h = await draw(
      <LinkCard from={10} to={11} offers={offers} onChoose={onChoose} onCancel={onCancel} />,
    );
    expect(h.querySelector('[role="alert"]')?.textContent).toContain("#10 is planned later");
    expect(btn(h, "#11 first, then #10").disabled).toBe(true);
    expect(h.textContent).toContain("close a cycle");
    expect(btn(h, "#10 is a duplicate of #11").disabled).toBe(true);
    await act(async () => btn(h, "#10 first, then #11").click());
    expect(onChoose).toHaveBeenLastCalledWith(offers[0]!.link);
    await act(async () => btn(h, "Related link").click());
    expect(onChoose).toHaveBeenLastCalledWith(offers[2]!.link);
    await act(async () => btn(h, "Cancel").click());
    expect(onCancel).toHaveBeenCalled();
  });

  it("writing turns every kind off; an error is shown", async () => {
    const h = await draw(<LinkCard from={10} to={11} offers={offers} writing error="No." />);
    expect(btn(h, "Related link").disabled).toBe(true);
    expect(h.textContent).toContain("No.");
  });

  it("tooltips: type, title, sprint, team, parent; not loaded says so", () => {
    expect(
      endTooltip(10, { type: "PBI", title: "T", sprint: "S1", team: "A", parent: "Feature: F" }),
    ).toBe("PBI #10 · T · S1 · A · Feature: F");
    expect(endTooltip(11, undefined)).toBe("#11 · not loaded");
  });
});
