// Screenshots of Storybook stories, for the ui-check self-check (docs/design-system.md).
//
//   node scripts/shoot-stories.mjs [--build] [--themes dark,light] [--widths 260,300,340] [--dpr 1,1.25,1.5] <story-id>...
//
// Story ids are Storybook's: "rows-track--default", "screens-sidebar--work-tab". Reads storybook-static/
// (--build runs `npm run storybook:build` first), writes .cache/shots/<id>-<theme>-<width>.png (…-<width>@<dpr>x.png
// when --dpr is given) and prints the paths.
// Defaults: themes dark and light (the supported ones; hc-dark and hc-light still work if asked); width 300 (the content width; the story's own 16 px padding comes on top).
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const site = join(root, "storybook-static");
const out = join(root, ".cache", "shots");

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const [value] = args.splice(i, 2).slice(1);
  return value.split(",");
};
const build = args.includes("--build");
const themes = option("themes", ["dark", "light"]);
const widths = option("widths", ["300"]); // the sidebar's width; panels (timeline, planner, details): 700
const dprs = option("dpr", undefined); // absent: 2, the file name without a suffix
const ids = args.filter((a) => a !== "--build");

if (ids.length === 0) {
  console.error(
    "usage: node scripts/shoot-stories.mjs [--build] [--themes …] [--widths …] <story-id>...",
  );
  process.exit(1);
}
if (build) execSync("npm run storybook:build", { cwd: root, stdio: "inherit" });
if (!existsSync(join(site, "iframe.html"))) {
  console.error("storybook-static/ is missing: run with --build");
  process.exit(1);
}

const entries = JSON.parse(readFileSync(join(site, "index.json"), "utf8")).entries;
const unknown = ids.filter((id) => entries[id]?.type !== "story");
if (unknown.length > 0) {
  const groups = [...new Set(unknown.map((id) => id.split("--")[0]))];
  const near = Object.keys(entries).filter(
    (k) => groups.some((g) => k.startsWith(`${g}--`)) && entries[k].type === "story",
  );
  console.error(
    `unknown story id: ${unknown.join(", ")}${near.length ? `\nin that group: ${near.join(", ")}` : ""}\n(stale? run with --build)`,
  );
  process.exit(1);
}

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(
    /^(\.\.[/\\])+/,
    "",
  );
  const file = join(site, path === "/" ? "index.html" : path);
  if (!file.startsWith(site) || !existsSync(file)) return res.writeHead(404).end();
  res
    .writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" })
    .end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

mkdirSync(out, { recursive: true });
// CHROME_PATH, else a Chrome or Chromium in a usual place, else Playwright's own (as design/scripts/render.ts).
const executablePath = [
  process.env["CHROME_PATH"],
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p !== undefined && existsSync(p));
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  for (const id of ids) {
    for (const theme of themes) {
      for (const width of widths) {
        for (const dpr of dprs ?? ["2"]) {
          const page = await browser.newPage({
            viewport: { width: Number(width) + 32, height: 900 },
            deviceScaleFactor: Number(dpr),
          });
          await page.goto(
            `${base}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`,
          );
          await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(400); // let entry motion settle
          const file = join(out, `${id}-${theme}-${width}${dprs ? `@${dpr}x` : ""}.png`);
          await page.locator("#storybook-root").screenshot({ path: file, animations: "disabled" });
          console.log(file);
          await page.close();
        }
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
