import { describe, expect, it, vi } from "vitest";
import {
  createSiren,
  SIREN_LENGTH,
  SIREN_NOTES,
  SOUND_VOLUME,
  sirenStep,
  sirenWanted,
} from "./siren";

describe("the siren notes (OLD alarm)", () => {
  it("is a two-tone square siren, short and quiet", () => {
    const tones = SIREN_NOTES.map((n) => n.frequency);
    expect(new Set(tones).size).toBe(2);
    expect(tones.every((t, i) => i === 0 || t !== tones[i - 1])).toBe(true);
    expect(SIREN_NOTES.every((n) => n.wave === "square" && n.duration > 0 && n.start >= 0)).toBe(
      true,
    );
    expect(SIREN_LENGTH).toBeLessThanOrEqual(2);
    expect(SOUND_VOLUME).toBeLessThanOrEqual(0.2);
  });
});

describe("when the siren sounds", () => {
  it("needs the flag and a visible view", () => {
    expect(sirenWanted(true, true)).toBe(true);
    expect(sirenWanted(true, false)).toBe(false);
    expect(sirenWanted(false, true)).toBe(false);
  });

  it("starts on the rising edge and stops on the falling one", () => {
    expect(sirenStep(false, true)).toBe("start");
    expect(sirenStep(true, true)).toBeUndefined();
    expect(sirenStep(true, false)).toBe("stop");
    expect(sirenStep(false, false)).toBeUndefined();
  });

  it("plays once per break and is cut on fix or hide", () => {
    const player = { start: vi.fn(), stop: vi.fn() };
    const set = createSiren(player);
    set(false);
    set(true);
    set(true);
    expect(player.start).toHaveBeenCalledTimes(1);
    expect(player.start).toHaveBeenCalledWith(SIREN_NOTES);
    set(false);
    expect(player.stop).toHaveBeenCalledTimes(1);
    set(true);
    expect(player.start).toHaveBeenCalledTimes(2);
  });
});
