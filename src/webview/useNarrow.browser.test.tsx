import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useNarrow } from "./useNarrow.ts";

function Probe() {
  const [ref, narrow] = useNarrow();
  return (
    <div data-panel="">
      <span ref={ref} data-testid="probe">
        {narrow ? "narrow" : "wide"}
      </span>
    </div>
  );
}

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

describe("useNarrow", () => {
  it("is true below 560 px of panel width and follows the resize", async () => {
    host = document.createElement("div");
    host.style.width = "400px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<Probe />));
    expect(host.textContent).toBe("narrow");
    host.style.width = "560px";
    await vi.waitFor(() => expect(host!.textContent).toBe("wide"));
    host.style.width = "559px";
    await vi.waitFor(() => expect(host!.textContent).toBe("narrow"));
  });

  it("stays false without a panel", async () => {
    function Bare() {
      const [ref, narrow] = useNarrow();
      return <span ref={ref}>{narrow ? "narrow" : "wide"}</span>;
    }
    host = document.createElement("div");
    host.style.width = "100px";
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<Bare />));
    expect(host.textContent).toBe("wide");
  });
});
