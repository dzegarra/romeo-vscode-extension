import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinkStore, usePlannerLinkDrag } from "./usePlannerLinkDrag.ts";

// The link drag in a real browser (034 T007; old `usePlannerLinkDrag.test`, PLANNER-85): the line, the lit target,
// where a release links, Esc, the edges.

function Host({
  enabled = true,
  onLink,
  onCancel,
  store,
}: {
  enabled?: boolean;
  onLink: (a: number, b: number, at: { x: number; y: number }) => void;
  onCancel?: () => void;
  store: LinkStore;
}) {
  const area = useRef<HTMLDivElement>(null);
  const begin = usePlannerLinkDrag(store, {
    area,
    enabled,
    onLink,
    ...(onCancel ? { onCancel } : {}),
  });
  return (
    <div
      ref={area}
      data-testid="area"
      style={{ position: "relative", width: 400, height: 300, overflow: "auto" }}
    >
      <div style={{ width: 2000, height: 1500, position: "relative" }}>
        <div data-tip="item" data-id="10" style={box(20, 20)}>
          <button
            type="button"
            aria-label="handle"
            style={{ position: "absolute", right: 0, top: 10, width: 10, height: 10 }}
            onPointerDown={(event) => {
              begin(10, event);
            }}
          />
        </div>
        <div data-tip="item" data-id="11" style={box(200, 20)} />
        <div data-tip="feature" data-id="12" style={box(200, 120)} />
      </div>
    </div>
  );
}
const box = (left: number, top: number) =>
  ({ position: "absolute", left, top, width: 100, height: 60, background: "#888" }) as const;

let root: Root | undefined;
let host: HTMLDivElement | undefined;
const move = (x: number, y: number) =>
  act(async () => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true }),
    );
  });
const up = (x: number, y: number) =>
  act(async () => {
    window.dispatchEvent(new PointerEvent("pointerup", { clientX: x, clientY: y, bubbles: true }));
  });
const esc = () =>
  act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

async function mount(props: Parameters<typeof Host>[0]) {
  host ??= document.createElement("div");
  document.body.append(host);
  root ??= createRoot(host);
  await act(async () => root!.render(<Host {...props} />));
  const q = (selector: string) => host!.querySelector<HTMLElement>(selector)!;
  const handle = q('[aria-label="handle"]');
  const h = handle.getBoundingClientRect();
  const centre = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const press = () =>
    act(async () => {
      handle.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: h.left + 5,
          clientY: h.top + 5,
        }),
      );
    });
  return { q, press, centre, handle, area: q('[data-testid="area"]') };
}

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  vi.restoreAllMocks();
});

describe("usePlannerLinkDrag (034 T007, PLANNER-85)", () => {
  it("dragging from the handle onto another card lights it and releases onLink(first, second)", async () => {
    const onLink = vi.fn();
    const store = new LinkStore();
    const { q, press, centre } = await mount({ onLink, store });
    const other = q('[data-id="11"]');
    const at = centre(other);
    await press();
    await move(at.x, at.y);
    expect(store.state).toMatchObject({ from: 10, target: 11, x: at.x, y: at.y });
    expect(other.hasAttribute("data-link-target")).toBe(true);
    await up(at.x, at.y);
    expect(onLink).toHaveBeenCalledWith(10, 11, at);
    expect(store.state).toBeUndefined();
    expect(other.hasAttribute("data-link-target")).toBe(false);
  });

  it("marks the board as dragging while the line is drawn, so no hover card shows", async () => {
    const store = new LinkStore();
    const { press, centre, q, area } = await mount({ onLink: vi.fn(), store });
    const at = centre(q('[data-id="11"]'));
    await press();
    expect(area.hasAttribute("data-dragging")).toBe(false);
    await move(at.x, at.y);
    expect(area.hasAttribute("data-dragging")).toBe(true);
    await up(at.x, at.y);
    expect(area.hasAttribute("data-dragging")).toBe(false);
  });

  it("a small move is no drag: nothing is drawn and a release links nothing", async () => {
    const onLink = vi.fn();
    const store = new LinkStore();
    const { press, handle } = await mount({ onLink, store });
    const h = handle.getBoundingClientRect();
    await press();
    await move(h.left + 6, h.top + 6);
    expect(store.state).toBeUndefined();
    await up(h.left + 6, h.top + 6);
    expect(onLink).not.toHaveBeenCalled();
  });

  it("released over itself, a Feature card or the empty board: no link, the drag just ends", async () => {
    const onLink = vi.fn();
    const store = new LinkStore();
    const { press, centre, q, area } = await mount({ onLink, store });
    for (const point of [
      centre(q('[data-id="10"]')),
      centre(q('[data-tip="feature"]')),
      { x: 350, y: 250 },
    ]) {
      await press();
      await move(point.x, point.y);
      expect(store.state?.target).toBeUndefined();
      await up(point.x, point.y);
      expect(store.state).toBeUndefined();
      expect(area.hasAttribute("data-dragging")).toBe(false);
    }
    expect(onLink).not.toHaveBeenCalled();
  });

  it("Esc cancels the drag: no link, the target goes out, onCancel is called", async () => {
    const onLink = vi.fn();
    const onCancel = vi.fn();
    const store = new LinkStore();
    const { press, centre, q } = await mount({ onLink, onCancel, store });
    const other = q('[data-id="11"]');
    const at = centre(other);
    await press();
    await move(at.x, at.y);
    await esc();
    expect(store.state).toBeUndefined();
    expect(other.hasAttribute("data-link-target")).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);
    await up(at.x, at.y);
    expect(onLink).not.toHaveBeenCalled();
  });

  it("while disabled (locked, a write, a card open) nothing starts", async () => {
    const onLink = vi.fn();
    const store = new LinkStore();
    const { press, centre, q } = await mount({ onLink, store, enabled: false });
    const at = centre(q('[data-id="11"]'));
    await press();
    await move(at.x, at.y);
    await up(at.x, at.y);
    expect(store.state).toBeUndefined();
    expect(onLink).not.toHaveBeenCalled();
  });

  it("scrolls the board at all four edges and keeps the line on the source card", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    const store = new LinkStore();
    const { press, area } = await mount({ onLink: vi.fn(), store });
    const r = area.getBoundingClientRect();
    area.scrollLeft = 300;
    area.scrollTop = 300;
    await press();
    const frame = () =>
      act(async () => {
        frames.shift()?.(0);
      });
    // Bottom right
    await move(r.right - 2, r.bottom - 2);
    const x0 = store.state!.x0;
    await frame();
    expect(area.scrollLeft).toBeGreaterThan(300);
    expect(area.scrollTop).toBeGreaterThan(300);
    expect(store.state!.x0).toBeLessThan(x0);
    // Top left
    const before = { left: area.scrollLeft, top: area.scrollTop };
    await move(r.left + 2, r.top + 2);
    await frame();
    expect(area.scrollLeft).toBeLessThan(before.left);
    expect(area.scrollTop).toBeLessThan(before.top);
    await esc();
  });
});
