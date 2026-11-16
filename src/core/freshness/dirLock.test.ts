import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tryLock } from "./dirLock";
import { MemoryFs } from "./testing/memoryFs";

const LOCK = "/storage/shared-fetch/contoso/p/fabrikam/fast.lock";

describe("tryLock (006 FR-015, T021)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-16T09:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const fs = new MemoryFs(() => Date.now());
    return { fs, o: { fs, now: () => Date.now(), staleMs: 30_000 } };
  };

  it("one window takes it, a second finds it held, and takes it after the release", async () => {
    const { o } = setup();
    const a = await tryLock(LOCK, o);
    expect(a).toBeTypeOf("function");
    expect(await tryLock(LOCK, o)).toBeUndefined();
    await a?.();
    expect(await tryLock(LOCK, o)).toBeTypeOf("function");
  });

  it("a lock of a crashed window expires", async () => {
    const { fs, o } = setup();
    fs.dirs.set(LOCK, Date.now() - 30_001);
    expect(await tryLock(LOCK, o)).toBeTypeOf("function");
  });

  it("a held lock is touched, so a long fetch keeps it", async () => {
    const { o } = setup();
    const a = await tryLock(LOCK, o);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(await tryLock(LOCK, o)).toBeUndefined();
    await a?.();
  });

  it("a folder that cannot be used rejects (the caller fetches alone)", async () => {
    const { fs, o } = setup();
    fs.failNext("mkdir");
    await expect(tryLock(LOCK, o)).rejects.toMatchObject({ code: "EACCES" });
  });

  it("a release twice is harmless", async () => {
    const { o } = setup();
    const a = await tryLock(LOCK, o);
    await a?.();
    const b = await tryLock(LOCK, o);
    await a?.(); // must not remove b's lock
    expect(await tryLock(LOCK, o)).toBeUndefined();
    await b?.();
  });
});
