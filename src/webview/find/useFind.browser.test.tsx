import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { toggleValue } from "../../core/find/filters.ts";
import type { FindState } from "../../core/find/query.ts";
import { useFind, useFindWalk, type Find, type FindWalk } from "./useFind.ts";
import { useVsCodeState } from "../vscode.ts";

type Target = { token: string };

let find: Find;
let walk: FindWalk<Target>;
let saveZoom: (zoom: number) => void;
const reveal = vi.fn();
const onEscape = vi.fn();

interface Props {
  hits?: string[];
  targets?: string[];
  start?: { token: string; reveal: boolean };
  box?: boolean;
}

function Page({ hits = [], targets = hits, start, box = true }: Props) {
  const [saved, setSaved] = useVsCodeState<{ zoom: number; find?: FindState }>({ zoom: 1 });
  saveZoom = (zoom) => setSaved({ zoom });
  find = useFind({ saved: saved.find, onSave: (f) => setSaved({ find: f }), onEscape });
  walk = useFindWalk<Target>({
    hits: new Set(hits),
    targets: targets.map((token) => ({ token })),
    reveal,
    start,
  });
  return (
    <div>
      {box && (
        <input
          aria-label="Find"
          ref={find.inputRef}
          value={find.typed}
          onChange={(e) => find.setText(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && find.escape()}
        />
      )}
      <button type="button">Elsewhere</button>
      <div role="dialog">
        <button type="button">In a dialog</button>
      </div>
    </div>
  );
}

let root: Root | undefined;
let host: HTMLDivElement | undefined;
let stored: unknown;
const holder = globalThis as { __vscodeApi?: unknown };

async function render(props: Props = {}) {
  holder.__vscodeApi = {
    postMessage: () => undefined,
    getState: () => stored,
    setState: (s: unknown) => (stored = s),
  };
  if (!root) {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }
  await act(async () => root!.render(<Page {...props} />));
}
const unmount = async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
};

afterEach(async () => {
  await unmount();
  stored = undefined;
  delete holder.__vscodeApi;
  reveal.mockClear();
  onEscape.mockClear();
});

const input = () => host!.querySelector("input")!;
const button = (name: string) =>
  [...host!.querySelectorAll("button")].find((b) => b.textContent === name)!;
const press = (keys: string) => act(async () => userEvent.keyboard(keys));

describe("useFind (042/FR-003, FR-005)", () => {
  it("the board follows the text once it settles, and a cleared one at once", async () => {
    await render();
    await act(async () => find.setText("lo"));
    expect([find.typed, find.state.text]).toEqual(["lo", ""]);
    await vi.waitFor(() => expect(find.state.text).toBe("lo"));
    await act(async () => find.setText(""));
    expect(find.state.text).toBe("");
  });

  it("saves beside the page's other keys and comes back after a hidden tab", async () => {
    stored = { zoom: 3 };
    await render();
    await act(async () => {
      find.setText("login");
      find.setFilter("badges", (old) => toggleValue(old, "late"));
      find.setFocus({ id: 7, chain: true });
    });
    await act(async () => saveZoom(5));
    const saved = {
      text: "login",
      filters: [{ property: "badges", values: ["late"] }],
      focus: { id: 7, chain: true },
    };
    expect(stored).toEqual({ zoom: 5, find: saved });
    await unmount();
    await render();
    expect(find.typed).toBe("login");
    expect(find.state).toEqual(saved);
    await act(async () => find.setFilter("badges", (old) => toggleValue(old, "late")));
    expect(find.state.filters).toEqual([]);
  });

  it("sets and clears one filter and all of them (062/FR-009, FR-018)", async () => {
    await render();
    await act(async () => {
      find.setFilter("tags", (old) => toggleValue(old, "api"));
      find.setFilter("effort", (old) => ({ ...old, from: 5 }));
      find.setFilter("tags", (old) => toggleValue(old, "web"));
    });
    // A property keeps its place.
    expect(find.state.filters).toEqual([
      { property: "tags", values: ["api", "web"] },
      { property: "effort", values: [], from: 5 },
    ]);
    await act(async () => find.clearFilter("tags"));
    expect(find.state.filters.map((f) => f.property)).toEqual(["effort"]);
    await act(async () =>
      find.setFilter("effort", ({ property, values }) => ({ property, values })),
    );
    expect(find.state.filters).toEqual([]);
    await act(async () => {
      find.setFilter("tags", (old) => ({ ...old, none: true }));
      find.setFilter("type", (old) => toggleValue(old, "Bug"));
    });
    await act(async () => {
      find.clearFilter("tags");
      find.clearFilter("type");
    });
    expect(find.state.filters).toEqual([]);
  });

  it("Esc leaves the filters, and so does a reload; the × ends them (062/FR-018, FR-023)", async () => {
    await render();
    await act(async () => {
      find.setText("login");
      find.setFocus({ id: 7, chain: true });
      find.setFilter("tags", (old) => toggleValue(old, "api"));
    });
    const filters = [{ property: "tags", values: ["api"] }];
    input().focus();
    await press("{Escape}");
    await press("{Escape}");
    button("Elsewhere").focus();
    await press("{Escape}");
    expect([find.typed, find.state.focus, find.state.filters]).toEqual(["", undefined, filters]);
    await unmount();
    await render();
    expect(find.state.filters).toEqual(filters);
    await act(async () => {
      find.setText("login");
      find.setFocus({ id: 7, chain: true });
    });
    await act(async () => find.clear());
    expect([find.typed, find.state.focus, find.state.filters]).toEqual(["", undefined, []]);
  });

  it("reads a state saved with badges as no filters", async () => {
    stored = { zoom: 1, find: { text: "login", badges: ["late"] } };
    await render();
    expect(find.state).toEqual({ text: "login", filters: [] });
    expect(stored).toEqual({ zoom: 1, find: { text: "login", filters: [] } });
  });

  it("Ctrl + F puts the cursor in the box; without a box the key is left alone", async () => {
    await render();
    button("Elsewhere").focus();
    await press("{Control>}f{/Control}");
    expect(document.activeElement).toBe(input());
    await render({ box: false });
    const event = new KeyboardEvent("keydown", { key: "f", ctrlKey: true, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("Esc in the box clears the text, then the chain", async () => {
    await render();
    await act(async () => {
      find.setText("login");
      find.setFocus({ id: 7, chain: true });
    });
    input().focus();
    await press("{Escape}");
    expect([find.typed, find.state.focus?.id]).toEqual(["", 7]);
    await press("{Escape}");
    expect(find.state.focus).toBeUndefined();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("Esc elsewhere ends the chain and tells the page; in a dialog it does neither", async () => {
    await render();
    await act(async () => {
      find.setText("login");
      find.setFocus({ id: 7, chain: true });
    });
    button("In a dialog").focus();
    await press("{Escape}");
    expect(find.state.focus?.id).toBe(7);
    button("Elsewhere").focus();
    await press("{Escape}");
    expect(find.state.focus).toBeUndefined();
    expect(find.typed).toBe("login");
    expect(onEscape).toHaveBeenCalledTimes(1);
  });
});

describe("useFindWalk (042/FR-002)", () => {
  it("picks no match by itself; next and previous go around and reveal", async () => {
    await render({ hits: ["a", "b"] });
    expect([walk.position, reveal.mock.calls.length]).toEqual([0, 0]);
    await act(async () => walk.previous());
    expect(walk.current?.token).toBe("b");
    await act(async () => walk.next());
    expect([walk.current?.token, walk.position]).toEqual(["a", 1]);
    expect(reveal.mock.calls.map(([t]) => (t as Target).token)).toEqual(["b", "a"]);
  });

  it("reveals again when the only match is asked for again", async () => {
    await render({ hits: ["a"] });
    await act(async () => walk.next());
    await act(async () => walk.next());
    expect(reveal).toHaveBeenCalledTimes(2);
  });

  it("keeps the current match while it matches, without scrolling", async () => {
    await render({ hits: ["a", "b"] });
    await act(async () => walk.next());
    await render({ hits: ["c", "a"] });
    expect([walk.current?.token, walk.position]).toEqual(["a", 2]);
    await render({ hits: ["c"] });
    expect(walk.position).toBe(0);
    await render({ hits: ["a", "c"] });
    expect(walk.position).toBe(0);
    expect(reveal).toHaveBeenCalledTimes(1);
  });

  it("starts a chain on its card without scrolling; an item asked for waits for the layout", async () => {
    await render({ hits: ["a", "b"], start: { token: "b", reveal: false } });
    expect(walk.current?.token).toBe("b");
    expect(reveal).not.toHaveBeenCalled();
    await render({ hits: ["c"], targets: [], start: { token: "c", reveal: true } });
    expect(reveal).not.toHaveBeenCalled();
    await render({ hits: ["c"], start: { token: "c", reveal: true } });
    expect(reveal).toHaveBeenCalledTimes(1);
  });
});
