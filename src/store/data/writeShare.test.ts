import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WorkItemRow } from "../../core/data/types";
import { DataLayer } from "./dataLayer";
import { startWriteShare, type WriteShare } from "./writeShare";

let dir: string;
const open: WriteShare[] = [];
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "write-share-"));
});
afterEach(async () => {
  open.splice(0).forEach((s) => s.dispose());
  await rm(dir, { recursive: true, force: true });
});

const seed = (layer: DataLayer, rev: number, state: string) =>
  layer.collections.applyAnswers([
    {
      answer: {
        id: 1,
        rev,
        fields: { "System.State": state },
        readAt: 1,
        fieldsAsked: ["System.State"],
      },
      project: "P",
    },
  ]);
const row = (rev: number, state: string): WorkItemRow => ({
  key: "o:1",
  id: 1,
  project: "P",
  rev,
  fields: { "System.State": state },
  fieldsRead: { "System.State": 5 },
});
const state = (l: DataLayer) => l.collections.workItems.get("o:1")?.fields["System.State"];
const files = () => readdir(path.join(dir, "writes", "o")).catch(() => [] as string[]);
const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));

function twoWindows() {
  const a = new DataLayer("o");
  const b = new DataLayer("o");
  seed(a, 5, "New");
  seed(b, 5, "New");
  const sa = startWriteShare(a, dir, "wa");
  const sb = startWriteShare(b, dir, "wb");
  open.push(sa, sb);
  return { a, b, sa, sb };
}

describe("writeShare", () => {
  it("shows a write answered in window A in window B", async () => {
    const { b, sa } = twoWindows();
    sa.onAnswered(row(6, "Active"));
    await expect.poll(() => state(b)).toBe("Active");
    expect(b.collections.workItems.get("o:1")?.rev).toBe(6);
  });

  it("A ignores its own file", async () => {
    const { a, sa } = twoWindows();
    // The write's answer is in B's file only: A's held row stays as it is.
    sa.onAnswered(row(6, "Active"));
    await expect.poll(files).toHaveLength(1);
    await wait();
    expect(state(a)).toBe("New");
  });

  it("a lower rev does not overwrite", async () => {
    const { b, sa } = twoWindows();
    seed(b, 9, "Closed");
    sa.onAnswered(row(6, "Active"));
    await expect.poll(files).toHaveLength(1);
    await wait();
    expect(state(b)).toBe("Closed");
    expect(b.collections.workItems.get("o:1")?.rev).toBe(9);
  });

  it("removes files older than 10 minutes", async () => {
    const { sa } = twoWindows();
    sa.onAnswered(row(6, "Active"));
    await expect.poll(files).toHaveLength(1);
    const old = path.join(dir, "writes", "o", "wz-0.json");
    await writeFile(old, "{}");
    const t = new Date(Date.now() - 11 * 60_000);
    await utimes(old, t, t);
    sa.onAnswered(row(7, "Done")); // any share sweeps
    await expect.poll(files).not.toContain("wz-0.json");
    expect(await files()).toHaveLength(2);
  });
});
