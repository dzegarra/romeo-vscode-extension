import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react-sync";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../tokens.css";
import "./page.css";
import { boxes, PHOTO_A, photoOf, sendAvatars, wantedKeys } from "../testing/avatars.ts";
import { installHarness, type Harness } from "../testing/harness.ts";
import { App } from "./App.tsx";
import { TODAY } from "./fixtures.ts";
import { largeCapacityFixture } from "./largeFixture.ts";

// The Capacity planner's photos (016, 056/FR-010, FR-011): people are named by identity id, photos by graph descriptor.

MotionGlobalConfig.skipAnimations = true;
const LARGE = largeCapacityFixture();
const [PERSON] = LARGE.capacity.people!;
let root: Root | undefined;
let host: HTMLDivElement | undefined;

async function mount(people = LARGE.capacity.people!): Promise<Harness> {
  const h = installHarness();
  host = document.createElement("div");
  host.style.width = "900px";
  host.style.height = "800px";
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<App view="capacity" today={TODAY} />));
  for (const m of [LARGE.plan, { ...LARGE.capacity, people }]) await act(async () => h.send(m));
  return h;
}
const press = (name: string) =>
  act(async () =>
    [...host!.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === name)!.click(),
  );

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
});

describe("Capacity planner photos", () => {
  it("asks by photo key and draws the photo in By team and Members capacity", async () => {
    const h = await mount();
    await vi.waitFor(() => expect(wantedKeys(h)).toContain(PERSON!.photo));
    // One key the host does not know as a photo key would refuse the whole message.
    expect(wantedKeys(h).every((k) => k.startsWith("aad."))).toBe(true);
    await act(async () => sendAvatars(h, { [PERSON!.photo!]: PHOTO_A }));
    const drawn = () => boxes(host!, PERSON!.name).map(photoOf);
    await vi.waitFor(() => expect(drawn()).toContain(PHOTO_A));
    await act(async () => h.send({ type: "sharedData", ...LARGE.shared }));
    await press("Members capacity");
    await vi.waitFor(() => expect(drawn()).toEqual([PHOTO_A]));
  });

  it("a person with no known photo key keeps the initials and is not asked for", async () => {
    const h = await mount(
      LARGE.capacity.people!.map((p) => (p === PERSON ? { key: p.key, name: p.name } : p)),
    );
    await vi.waitFor(() => expect(wantedKeys(h).length).toBeGreaterThan(0));
    expect(wantedKeys(h)).not.toContain(PERSON!.key);
    expect(boxes(host!, PERSON!.name).map(photoOf)).not.toContain(PHOTO_A);
  });
});
