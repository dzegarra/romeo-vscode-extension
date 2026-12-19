import { describe, expect, it } from "vitest";
import { createWantList } from "./wants";

const tick = () => Promise.resolve();

describe("createWantList (056 D9b)", () => {
  it("asks once per microtask for every registered key", async () => {
    const calls: string[][] = [];
    const list = createWantList<string>((k) => calls.push(k), 10);
    list.register("a");
    list.register("b");
    expect(calls).toEqual([]);
    await tick();
    expect(calls).toEqual([["a", "b"]]);
  });

  it("splits into chunks of the maximum size", async () => {
    const calls: string[][] = [];
    const list = createWantList<string>((k) => calls.push(k), 2);
    for (const k of ["a", "b", "c", "d", "e"]) list.register(k);
    await tick();
    expect(calls.map((c) => c.length)).toEqual([2, 2, 1]);
  });

  it("counts references: a key held twice is asked once and survives one unregister", async () => {
    const calls: string[][] = [];
    const list = createWantList<string>((k) => calls.push(k), 10);
    const u1 = list.register("a");
    const u2 = list.register("a");
    await tick();
    u1();
    u1();
    list.register("a");
    await tick();
    u2();
    expect(calls).toEqual([["a"]]);
  });

  it("does not ask for a key unregistered before the flush", async () => {
    const calls: string[][] = [];
    const list = createWantList<string>((k) => calls.push(k), 10);
    list.register("a")();
    await tick();
    expect(calls).toEqual([]);
  });

  it("never re-asks a posted key, until a resync", async () => {
    const calls: string[][] = [];
    const list = createWantList<string>((k) => calls.push(k), 10);
    const off = list.register("a");
    await tick();
    off();
    list.register("a");
    await tick();
    expect(calls).toHaveLength(1);
    list.resync();
    await tick();
    expect(calls).toEqual([["a"], ["a"]]);
  });

  it("keeps pending keys while disabled and asks them when requeued", async () => {
    const calls: string[][] = [];
    const list = createWantList<string>((k) => calls.push(k), 10);
    list.setEnabled(false);
    list.register("a");
    await tick();
    expect(calls).toEqual([]);
    list.setEnabled(true);
    list.requeue();
    await tick();
    expect(calls).toEqual([["a"]]);
  });
});
