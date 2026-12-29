import { createServer } from "node:net";
import type { TestProject } from "vitest/node";

// One browser run at a time on this machine (globalSetup of the browser and stories projects). A run
// takes about 3 GB (Vitest plus Chrome): a few at once, from agents working in parallel, exhausted
// the memory and froze the computer. A second run waits here, before its Chrome starts.
//
// The lock is an abstract Unix socket: the kernel frees it when the process ends, even if killed, so
// it cannot go stale. Linux only; elsewhere, on CI and in watch mode there is no lock.
const LOCK = "\0romeo-vscode-extension-browser-tests";
const RETRY_MS = 1000;

const tryLock = () =>
  new Promise<boolean>((resolve, reject) => {
    const server = createServer((socket) => socket.destroy());
    server.once("error", (e: NodeJS.ErrnoException) =>
      e.code === "EADDRINUSE" ? resolve(false) : reject(e),
    );
    // unref: the lock does not keep the process alive.
    server.listen(LOCK, () => resolve(true)).unref();
  });

async function waitForLock(): Promise<void> {
  if (await tryLock()) return;
  console.log(
    "Another browser test run is in progress: waiting for it to end. Do not start another.",
  );
  while (!(await tryLock())) await new Promise((r) => setTimeout(r, RETRY_MS));
}

// Both projects of a run load this file: they share the lock of their process.
const shared = globalThis as { __romeoTestLock?: Promise<void> };

export default async function setup(project: TestProject): Promise<void> {
  if (process.platform !== "linux" || process.env["CI"] !== undefined) return;
  if (project.vitest.config.watch) return;
  await (shared.__romeoTestLock ??= waitForLock());
}
