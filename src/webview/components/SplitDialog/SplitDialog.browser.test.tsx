import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../tokens.css";
import "../../tailwind.css";
import { TARGET, typeOf } from "../ReleaseMoveDialog/releaseFixtures.stories.ts";
import { EPIC_PART, SPLIT } from "./splitFixtures.stories.ts";
import { SplitDialog } from "./SplitDialog.tsx";

let root: Root | undefined;
let host: HTMLDivElement | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

const wait = (ms = 200) => act(async () => new Promise<void>((r) => setTimeout(r, ms)));

const dialog = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const box = (id: number) =>
  dialog().querySelector<HTMLElement>(`[role=checkbox][aria-label^="#${String(id)} "]`)!;

describe("SplitDialog", () => {
  it("ticks what goes, by the row or the box, and confirms it", async () => {
    const onConfirm = vi.fn();
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <SplitDialog
          data={SPLIT}
          typeOf={typeOf}
          defaultTarget={TARGET}
          parts={{ target: TARGET, candidates: EPIC_PART }}
          onTarget={() => {}}
          onConfirm={onConfirm}
          onRetry={() => {}}
          onCancel={() => {}}
        />,
      ),
    );
    await wait();
    expect(button("Split").disabled).toBe(true);
    expect(dialog().textContent).toContain("Tick what goes to Release 2");
    expect(box(1071).getAttribute("aria-disabled")).toBe("true");
    expect(box(1071).closest("label")!.textContent).toContain("Active · stays");

    await act(async () => userEvent.click(box(1072).closest("label")!.children[2]!));
    expect(box(1072).getAttribute("aria-checked")).toBe("true");
    await act(async () => userEvent.click(box(1073)));
    expect(box(1073).getAttribute("aria-checked")).toBe("true");
    expect(dialog().textContent).toContain("Creates 1 item, moves 2 PBIs and 3 Tasks");

    await act(async () => userEvent.click(button("Split")));
    expect(onConfirm).toHaveBeenCalledWith(
      { target: TARGET, parts: {}, ticked: [1072, 1073] },
      expect.any(String),
    );
  });
});
