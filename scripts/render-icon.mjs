// Renders design/icon.svg (the store icon's source) to media/icon.png, 256x256, transparent outside the tile.
//
//   npm run icon:render
//
// Browser: CHROME_PATH, else a Chrome in a usual place, else Playwright's own.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve(import.meta.dirname, "..");
const svg = readFileSync(join(root, "design", "icon.svg"), "utf8");

const executablePath = [process.env["CHROME_PATH"], "/usr/bin/google-chrome"].find(
  (p) => p && existsSync(p),
);
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
  await page.setContent(
    `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:256px;height:256px}</style>${svg}`,
  );
  await page.screenshot({
    path: join(root, "media", "icon.png"),
    omitBackground: true,
    clip: { x: 0, y: 0, width: 256, height: 256 },
  });
} finally {
  await browser.close();
}
console.log("media/icon.png");
