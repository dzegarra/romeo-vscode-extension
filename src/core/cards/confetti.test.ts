import { describe, expect, it } from "vitest";
import {
  CONFETTI_MINUTES_DEFAULT,
  confettiMs,
  confettiOpacity,
  confettiPieces,
  normalizeConfettiMinutes,
} from "./confetti";

const MERGED = Date.parse("2026-11-05T10:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe("confettiOpacity (022 FR-017)", () => {
  it("is strongest just after the finish and fades over the minutes set", () => {
    expect(confettiOpacity(MERGED, MERGED, 60)).toBe(0.3);
    expect(confettiOpacity(MERGED, MERGED + 30 * MINUTE, 60)).toBe(0.21);
    expect(confettiOpacity(MERGED, MERGED + 59 * MINUTE, 60)).toBe(0.12);
  });

  it("scales the fade to the setting", () => {
    expect(confettiOpacity(MERGED, MERGED + 5 * MINUTE, 10)).toBe(0.21);
    expect(confettiOpacity(MERGED, MERGED + 10 * MINUTE, 10)).toBeUndefined();
  });

  it("ends once the time is over", () => {
    expect(confettiOpacity(MERGED, MERGED + HOUR, 60)).toBeUndefined();
    expect(confettiOpacity(MERGED, MERGED + 2 * HOUR, 60)).toBeUndefined();
  });

  it("0 minutes is off", () => {
    expect(confettiOpacity(MERGED, MERGED, 0)).toBeUndefined();
  });

  it("counts a finish after now as just finished, and nothing without a date", () => {
    expect(confettiOpacity(MERGED, MERGED - 5 * MINUTE, 60)).toBe(0.3);
    expect(confettiOpacity(Number.NaN, MERGED, 60)).toBeUndefined();
  });
});

describe("normalizeConfettiMinutes", () => {
  it("keeps a number of minutes from 0, else the default 60", () => {
    expect(normalizeConfettiMinutes(15)).toBe(15);
    expect(normalizeConfettiMinutes(0)).toBe(0);
    expect(normalizeConfettiMinutes(-1)).toBe(CONFETTI_MINUTES_DEFAULT);
    expect(normalizeConfettiMinutes("x")).toBe(CONFETTI_MINUTES_DEFAULT);
    expect(normalizeConfettiMinutes(undefined)).toBe(60);
    expect(confettiMs(2)).toBe(120_000);
  });
});

describe("confettiPieces", () => {
  it("gives the same pieces to one card and other pieces to another", () => {
    expect(confettiPieces("pr:14230")).toEqual(confettiPieces("pr:14230"));
    expect(confettiPieces("pr:14230")).not.toEqual(confettiPieces("pr:14231"));
  });

  it("spreads 16 pieces across the card, inside it", () => {
    const pieces = confettiPieces("67145");
    expect(pieces).toHaveLength(16);
    for (const piece of pieces) {
      expect(piece.left).toBeGreaterThanOrEqual(3);
      expect(piece.left).toBeLessThanOrEqual(97);
      expect(piece.rest).toBeGreaterThanOrEqual(5);
      expect(piece.rest).toBeLessThanOrEqual(85);
      expect(piece.delay).toBeLessThanOrEqual(0);
      expect(-piece.delay).toBeLessThanOrEqual(piece.fall);
    }
    expect(new Set(pieces.map((piece) => piece.colour)).size).toBe(6);
  });

  it("works with an empty key", () => {
    expect(confettiPieces("")).toHaveLength(16);
  });
});
