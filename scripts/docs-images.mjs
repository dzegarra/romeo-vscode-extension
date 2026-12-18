// The README's screenshots: every Storybook story tagged "readme" (`tags: ["readme"]` on the story).
//
//   npm run docs:images            (builds Storybook first)
//   node scripts/docs-images.mjs   (uses the storybook-static/ already built)
//
// Writes docs/images/<component>.png ("Screens/Release planner" → release-planner.png), or
// <component>-<story>.png when a component has several tagged stories, in the dark theme at 2x,
// trimmed to the content plus a small margin. The sidebar is shot at 300 px, panels at 1200 px.
// Then rewrites the README between its two `docs:images` markers: one image per tagged story, in
// Storybook's order, with the story's `parameters: { readme: { alt: "…" } }` as alt text. PNGs in
// docs/images/ that no tagged story makes any more are deleted.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const site = join(root, "storybook-static");
const out = join(root, "docs", "images");
const SIDEBAR_WIDTH = 300;
const PANEL_WIDTH = 1200;
const MARGIN = 32; // device pixels kept around the content
const README = join(root, "README.md");
const IMAGE_URL =
  "https://raw.githubusercontent.com/dzegarra/romeo-vscode-extension/main/docs/images/";
const START = "<!-- docs:images start: written by `npm run docs:images`, do not edit -->";
const END = "<!-- docs:images end -->";

const readme = readFileSync(README, "utf8");
const startAt = readme.indexOf(START);
const endAt = readme.indexOf(END);
if (startAt === -1 || endAt < startAt) {
  console.error(`README.md needs the two markers, in this order:\n${START}\n${END}`);
  process.exit(1);
}

if (!existsSync(join(site, "index.json"))) {
  console.error("storybook-static/ is missing: run `npm run docs:images` (it builds Storybook)");
  process.exit(1);
}

const slug = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const tagged = Object.entries(JSON.parse(readFileSync(join(site, "index.json"), "utf8")).entries)
  .filter(([, entry]) => entry.type === "story" && entry.tags?.includes("readme"))
  .map(([id, entry]) => ({
    id,
    component: slug(entry.title.split("/").at(-1)),
    story: slug(entry.name),
  }));
if (tagged.length === 0) {
  console.error('no story is tagged "readme"');
  process.exit(1);
}
const perComponent = Map.groupBy(tagged, (s) => s.component);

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

// Crops a PNG to the pixels that differ from its bottom-right corner, plus MARGIN, in the browser
// (a canvas), so no image library is needed.
async function trim(page, png) {
  const data = await page.evaluate(
    async ({ b64, margin }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const { width: w, height: h } = img;
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, w, h).data;
      const at = (x, y) => (y * w + x) * 4;
      const bg = px.slice(at(w - 1, h - 1), at(w - 1, h - 1) + 3);
      const differs = (i) =>
        Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 12;
      let [x0, y0, x1, y1] = [w, h, -1, -1];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (differs(at(x, y))) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      if (x1 < 0) return b64;
      const cw = x1 - x0 + 1 + 2 * margin;
      const ch = y1 - y0 + 1 + 2 * margin;
      const crop = new OffscreenCanvas(cw, ch);
      const cctx = crop.getContext("2d");
      cctx.fillStyle = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`;
      cctx.fillRect(0, 0, cw, ch);
      cctx.drawImage(
        canvas,
        x0,
        y0,
        x1 - x0 + 1,
        y1 - y0 + 1,
        margin,
        margin,
        x1 - x0 + 1,
        y1 - y0 + 1,
      );
      const blob = await crop.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    },
    { b64: png.toString("base64"), margin: MARGIN },
  );
  return Buffer.from(data, "base64");
}

mkdirSync(out, { recursive: true });
// CHROME_PATH, else a Chrome or Chromium in a usual place, else Playwright's own (as shoot-stories.mjs).
const executablePath = [
  process.env["CHROME_PATH"],
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p !== undefined && existsSync(p));
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const images = [];
try {
  // Every alt text first, so a story without one stops the run before anything is written.
  const alts = new Map();
  const first = await browser.newPage();
  await first.goto(`${base}/iframe.html?id=${encodeURIComponent(tagged[0].id)}&viewMode=story`);
  await first.waitForFunction(() => window.__STORYBOOK_PREVIEW__?.storyStoreValue !== undefined);
  for (const { id } of tagged) {
    const alt = await first.evaluate(async (storyId) => {
      const story = await window.__STORYBOOK_PREVIEW__.storyStoreValue.loadStory({ storyId });
      return story.parameters?.readme?.alt;
    }, id);
    if (typeof alt !== "string" || alt.trim() === "") {
      throw new Error(`${id} is tagged "readme" but has no parameters: { readme: { alt: "…" } }`);
    }
    alts.set(id, alt.trim());
  }
  await first.close();

  for (const { id, component, story } of tagged) {
    const name = perComponent.get(component).length > 1 ? `${component}-${story}` : component;
    const width = component === "sidebar" ? SIDEBAR_WIDTH : PANEL_WIDTH;
    const page = await browser.newPage({
      viewport: { width: width + 32, height: 900 },
      deviceScaleFactor: 2,
    });
    await page.goto(
      `${base}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:dark`,
    );
    await page.waitForSelector("#storybook-root > *", { timeout: 15_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400); // let entry motion settle
    const alt = alts.get(id);
    const shot = await page.locator("#storybook-root").screenshot({ animations: "disabled" });
    const file = join(out, `${name}.png`);
    writeFileSync(file, await trim(page, shot));
    images.push({ name, alt, width: component === "sidebar" ? width : undefined });
    console.log(`${file}  ← ${id}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

const keep = new Set(images.map((i) => `${i.name}.png`));
for (const file of readdirSync(out)) {
  if (file.endsWith(".png") && !keep.has(file)) {
    rmSync(join(out, file));
    console.log(`removed ${join(out, file)}`);
  }
}

const attr = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
const block = images
  .map(({ name, alt, width }) =>
    width === undefined
      ? `![${alt.replaceAll("]", "\\]")}](${IMAGE_URL}${name}.png)`
      : `<img src="${IMAGE_URL}${name}.png" alt="${attr(alt)}" width="${width}">`,
  )
  .join("\n\n");
writeFileSync(
  README,
  `${readme.slice(0, startAt + START.length)}\n\n${block}\n\n${readme.slice(endAt)}`,
);
console.log(`README.md: ${images.length} images`);
