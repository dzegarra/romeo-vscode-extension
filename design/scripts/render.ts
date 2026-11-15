// Renders the local boards and previews built by build.ts (design/out/local) in Chrome:
// a screenshot of each to design/out/shots, and the fit check: on every sidebar board the list
// must end inside the board (16 px to spare).
//
// Usage: node design/scripts/render.ts [board-name…] (CHROME_PATH picks the browser)

import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const OUT = fileURLToPath(new URL("../out", import.meta.url));
const LOCAL = join(OUT, "local");
const SHOTS = join(OUT, "shots");

const only = process.argv.slice(2);
const files = readdirSync(LOCAL)
  .filter((f) => f.endsWith(".html"))
  .filter((f) => only.length === 0 || only.some((o) => f.startsWith(o)));

mkdirSync(SHOTS, { recursive: true });
// CHROME_PATH, else a Chrome or Chromium in a usual place, else Playwright's own Chromium.
const executablePath = [
  process.env["CHROME_PATH"],
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p !== undefined && existsSync(p));
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ["--no-sandbox"],
});
const page = await browser.newPage({
  viewport: { width: 1800, height: 1000 },
  reducedMotion: "reduce",
});
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

let clipped = 0;
for (const f of files) {
  await page.goto(`file://${join(LOCAL, f)}`);
  await page.waitForTimeout(500);
  const fit = await page.evaluate(() => {
    const board = document.getElementById("board");
    if (!board || board.dataset.sidebar !== "yes") return null;
    const list = board.querySelector('[role="tree"]');
    const b = board.getBoundingClientRect();
    const l = list?.getBoundingClientRect();
    return {
      board: Math.round(b.bottom - b.top),
      content: l ? Math.round(l.bottom - b.top + 16) : 0,
    };
  });
  const target = (await page.$("#board")) ?? (await page.$("#root"));
  await target?.screenshot({ path: join(SHOTS, f.replace(".html", ".png")) });
  if (fit) {
    const ok = fit.content <= fit.board;
    if (!ok) clipped++;
    console.log(
      `${f.padEnd(24)} ${ok ? "fits   " : "CLIPPED"} list ends at ${fit.content} px of ${fit.board}`,
    );
  }
}
await browser.close();
if (errors.length) console.log(`Errors in the pages:\n${[...new Set(errors)].join("\n")}`);
process.exitCode = clipped || errors.length ? 1 : 0;
