import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../tokens.css";
import { COMMITTED, DONE, S, T } from "../../../design/data.ts";
import type { CardShell } from "../../core/cards/models.ts";
import { MetaBadge } from "./MetaBadge/MetaBadge.tsx";
import { MiniTrack } from "./MiniTrack/MiniTrack.tsx";
import { RefBadge } from "./RefBadge/RefBadge.tsx";
import { StateButton } from "./StateButton/StateButton.tsx";
import { TeamBadge } from "./TeamBadge/TeamBadge.tsx";
import { WorkCard } from "./WorkCard/WorkCard.tsx";
import { CI_FAILED_MINE } from "./TrackBars/storyTracks.ts";

// 018 T011-T015: the pieces of the ported cards, in a real browser (sizes and states need CSS).
// The theme variables the tokens read (no VS Code here): a dark theme.
const THEME: Record<string, string> = {
  "--vscode-editor-background": "#1f1f1f",
  "--vscode-foreground": "#cccccc",
  "--vscode-editorWarning-foreground": "#cca700",
  "--vscode-errorForeground": "#f85149",
  "--vscode-charts-green": "#388a34",
  "--vscode-textLink-foreground": "#3794ff",
  "--vscode-focusBorder": "#007fd4",
  "--vscode-descriptionForeground": "#9d9d9d",
};
for (const [name, value] of Object.entries(THEME))
  document.documentElement.style.setProperty(name, value);

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = root = undefined;
});
async function draw(el: React.ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(el));
  return host;
}
const shell = (o: Partial<CardShell> = {}): CardShell => ({ key: "24", tone: "neutral", ...o });

describe("WorkCard", () => {
  it("is 48 px high when compact, whatever its content", async () => {
    const h = await draw(
      <div style={{ width: 300 }}>
        <WorkCard card={shell()} label="a" density="compact">
          <span>One line</span>
          <span>Two lines</span>
          <span>Three lines</span>
        </WorkCard>
        <WorkCard card={shell()} label="b" density="compact">
          <span>Short</span>
        </WorkCard>
      </div>,
    );
    const cards = [...h.querySelectorAll("article")];
    expect(cards.map((c) => c.getBoundingClientRect().height)).toEqual([48, 48]);
  });

  it("names the card, carries its data, and is a tree item inside a tree", async () => {
    const h = await draw(
      <>
        <WorkCard card={shell({ workItem: 24 })} label="Pay with a saved card" />
        <WorkCard card={shell()} label="b" as="li" />
      </>,
    );
    const card = h.querySelector("article")!;
    expect(card.getAttribute("aria-label")).toBe("Pay with a saved card");
    expect(card.getAttribute("data-wi")).toBe("24");
    expect(card.getAttribute("role")).toBe("listitem");
    expect(h.querySelector("li")!.getAttribute("role")).toBe("treeitem");
  });

  it("marks the current card, the highlight, and a loading card", async () => {
    const h = await draw(
      <>
        <WorkCard card={shell({ current: true })} label="a" highlighted />
        <WorkCard card={shell()} label="b" skeleton={4} />
      </>,
    );
    const [current, loading] = [...h.querySelectorAll("article")];
    expect(current!.getAttribute("aria-current")).toBe("true");
    expect(current!.classList.contains("is-hl")).toBe(true);
    expect(loading!.getAttribute("aria-busy")).toBe("true");
    expect(loading!.querySelectorAll("i")).toHaveLength(4);
  });

  it("shows the amber double frame, the dashed removed frame and the faded done look", async () => {
    const h = await draw(
      <>
        <WorkCard card={shell({ current: true, tone: "amber" })} label="a" />
        <WorkCard card={shell({ dashed: true })} label="b" />
        <WorkCard card={shell({ faded: true, tone: "green" })} label="c" />
      </>,
    );
    const [current, removed, done] = [...h.querySelectorAll("article")].map((c) =>
      getComputedStyle(c),
    );
    expect(current!.borderTopWidth).toBe("2px");
    expect(removed!.borderTopStyle).toBe("dashed");
    expect(Number(done!.opacity)).toBeLessThan(1);
  });

  it("swaps its face on a density switch and keeps one set of controls", async () => {
    const el = (density: "normal" | "compact") => (
      <WorkCard card={shell()} label="x" density={density}>
        <button type="button">{density}</button>
      </WorkCard>
    );
    const h = await draw(el("normal"));
    await act(async () => root!.render(el("compact")));
    await vi.waitFor(() => expect(h.querySelectorAll("button")).toHaveLength(1));
    expect(h.querySelector("button")!.textContent).toBe("compact");
  });
});

describe("StateButton", () => {
  const border = (el: Element) => getComputedStyle(el).borderTopColor;
  const background = (el: Element) => getComputedStyle(el).backgroundColor;
  const clear = "rgba(0, 0, 0, 0)";

  it("is a button on your items: a border only on hover, a background only while pressed", async () => {
    const onChangeState = vi.fn();
    const h = await draw(<StateButton state={COMMITTED} onChangeState={onChangeState} />);
    const button = h.querySelector("button")!;
    expect(border(button)).toBe(clear);
    expect(background(button)).toBe(clear);
    await userEvent.hover(button);
    expect(border(button)).not.toBe(clear);
    expect(background(button)).toBe(clear);
    await userEvent.click(button);
    expect(onChangeState).toHaveBeenCalledOnce();
  });

  it("gets a border on keyboard focus", async () => {
    const h = await draw(<StateButton state={COMMITTED} onChangeState={() => undefined} />);
    await userEvent.tab();
    expect(document.activeElement).toBe(h.querySelector("button"));
    expect(border(h.querySelector("button")!)).not.toBe(clear);
  });

  it("is a label on somebody else's item: no button, never a border or a background", async () => {
    const h = await draw(
      <StateButton state={COMMITTED} readOnly hovered pressed onChangeState={() => undefined} />,
    );
    expect(h.querySelector("button")).toBeNull();
    const label = h.querySelector("span")!;
    expect(label.textContent).toBe("Committed");
    await userEvent.hover(label);
    expect(border(label)).toBe(clear);
    expect(background(label)).toBe(clear);
  });

  it("does not let the click reach the card around it", async () => {
    const onCard = vi.fn();
    const h = await draw(
      <div onClick={onCard}>
        <StateButton state={DONE} onChangeState={() => undefined} />
      </div>,
    );
    await userEvent.click(h.querySelector("button")!);
    expect(onCard).not.toHaveBeenCalled();
  });

  it("draws a state the process no longer has with a dashed border and says why", async () => {
    const h = await draw(<StateButton state={S("Retired", "Unknown")} readOnly />);
    const label = h.querySelector("span")!;
    expect(getComputedStyle(label).borderTopStyle).toBe("dashed");
    expect(label.getAttribute("title")).toContain("no longer in the process");
  });
});

describe("TeamBadge and MetaBadge", () => {
  it("are exactly as high as a RefBadge, in both sizes", async () => {
    for (const size of ["md", "sm"] as const) {
      const h = await draw(
        <div style={{ display: "flex" }}>
          <RefBadge kind="item" id={1042} type={T.Pbi} size={size} />
          <TeamBadge name="Checkout" size={size} />
          <MetaBadge tag="checkout" size={size} />
          <MetaBadge priority={1} size={size} />
        </div>,
      );
      const heights = [...h.querySelector("div")!.children].map(
        (c) => c.getBoundingClientRect().height,
      );
      expect(heights, size).toEqual(Array(4).fill(size === "md" ? 20 : 16));
      await act(async () => root?.unmount());
      h.remove();
    }
  });

  it("names the team in full on hover and for a screen reader", async () => {
    const h = await draw(<TeamBadge name="Payments" />);
    const badge = h.querySelector("[role=img]")!;
    expect(badge.textContent).toBe("PAY");
    expect(badge.getAttribute("aria-label")).toBe("Team: Payments");
    await userEvent.hover(badge);
    await vi.waitFor(() =>
      expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Team: Payments"),
    );
  });

  it("colours priority 1 red, 2 amber and the others grey", async () => {
    const h = await draw(
      <>
        <MetaBadge priority={1} />
        <MetaBadge priority={2} />
        <MetaBadge priority={3} />
        <MetaBadge priority={4} />
        <MetaBadge tag="checkout" />
      </>,
    );
    const colours = [...h.querySelectorAll("span")].map((c) => getComputedStyle(c).backgroundColor);
    expect(new Set(colours.slice(2)).size).toBe(1);
    expect(colours[0]).not.toBe(colours[1]);
    expect(colours[0]).not.toBe(colours[2]);
    expect(colours[1]).not.toBe(colours[2]);
    expect([...h.querySelectorAll("span")].map((c) => c.textContent)).toEqual([
      "P1",
      "P2",
      "P3",
      "P4",
      "checkout",
    ]);
  });
});

describe("MiniTrack", () => {
  it("draws six segments, each state in its own colour, and tells the stations in its tooltip", async () => {
    const h = await draw(<MiniTrack stations={CI_FAILED_MINE} compact />);
    const mini = h.querySelector("[role=img]")!;
    expect(mini.children).toHaveLength(6);
    const [passed, , yourMove, notReached] = [...mini.children].map(
      (c) => getComputedStyle(c).backgroundColor,
    );
    expect(new Set([passed, yourMove, notReached]).size).toBe(3);
    expect(mini.getAttribute("title")).toContain("CI: your move, failed on PR 57");
  });
});
