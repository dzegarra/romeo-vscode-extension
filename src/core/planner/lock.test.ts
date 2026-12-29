import { describe, expect, it } from "vitest";
import { cleanLockMinutes, EditLock } from "./lock";

const MIN = 60_000;

function lockAt(minutes: number) {
  let now = 0;
  const lock = new EditLock(minutes, () => now);
  return { lock, at: (ms: number) => void (now = ms) };
}

describe("EditLock", () => {
  it("starts locked and unlocks for the minutes of the setting", () => {
    const { lock, at } = lockAt(10);
    expect(lock.locked).toBe(true);
    expect(lock.view()).toEqual({ locked: true });
    lock.unlock();
    expect(lock.view()).toEqual({ locked: false, remainingMinutes: 10 });
    at(90_000);
    expect(lock.view()).toEqual({ locked: false, remainingMinutes: 9 });
  });

  it("activity moves the deadline; idle time relocks", () => {
    const { lock, at } = lockAt(10);
    lock.unlock();
    at(8 * MIN);
    lock.touch();
    at(17 * MIN);
    expect(lock.expire()).toBe(false);
    at(18 * MIN);
    expect(lock.expire()).toBe(true);
    expect(lock.locked).toBe(true);
    expect(lock.expire()).toBe(false);
  });

  it("activity does not unlock; lock is immediate", () => {
    const { lock } = lockAt(10);
    lock.touch();
    expect(lock.locked).toBe(true);
    lock.unlock();
    lock.lock();
    expect(lock.locked).toBe(true);
  });

  it("uses new minutes at the next unlock", () => {
    const { lock } = lockAt(10);
    lock.setMinutes(2);
    lock.unlock();
    expect(lock.view()).toEqual({ locked: false, remainingMinutes: 2 });
  });

  it("gives the time to the next whole minute of the idle time left", () => {
    const { lock, at } = lockAt(3);
    expect(lock.msToNextMinute()).toBeUndefined();
    lock.unlock();
    expect(lock.msToNextMinute()).toBe(MIN);
    at(90_000);
    expect(lock.msToNextMinute()).toBe(30_000);
    at(2 * MIN);
    expect(lock.msToNextMinute()).toBe(MIN);
    at(3 * MIN - 1);
    expect(lock.msToNextMinute()).toBe(1);
    at(4 * MIN);
    expect(lock.msToNextMinute()).toBe(0);
  });

  it("cleans the setting", () => {
    expect(cleanLockMinutes(5.4)).toBe(5);
    expect(cleanLockMinutes(0)).toBe(5);
    expect(cleanLockMinutes("x")).toBe(5);
    expect(cleanLockMinutes(9999)).toBe(240);
  });
});
