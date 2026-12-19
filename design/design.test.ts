import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as Components from "../src/webview/components/index.ts";
import { type Child, buildBoards } from "./canvas.ts";
import { PREVIEW_META } from "./previewMeta.ts";
import { Previews } from "./previews.tsx";
import { dcFile } from "./scripts/build.ts";
import { tailwindThemeCss, webviewTokensCss } from "./tokens.ts";

const ROOT = join(import.meta.dirname, "..");
const COMPONENTS = join(ROOT, "src/webview/components");
const names = readdirSync(COMPONENTS, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "ui" && d.name !== "text") // baby-ui's source
  .map((d) => d.name);
const HARNESS = new Set(["Theme", "MotionDemo"]);

function componentsIn(node: Child, out = new Set<string>()): Set<string> {
  if (typeof node === "string") return out;
  if (node.component) out.add(node.component);
  for (const k of node.children ?? []) componentsIn(k, out);
  return out;
}

describe("one copy of each component", () => {
  const { boards } = buildBoards();

  it("boards outside Explorations mount components and never copy their markup or CSS", () => {
    for (const b of boards.filter((x) => x.page !== "explorations")) {
      const html = dcFile(b);
      expect(html, b.file).not.toMatch(/class="bu-/);
      expect(html.match(/<style>[\s\S]*?<\/style>/g), b.file).toEqual([
        "<style>\nbody{margin:0}\n</style>",
      ]);
      expect(html, b.file).toContain('<script src="ds/boardsui/components/bundle.js"></script>');
    }
  });

  it("boards mount only exported components and the design harness", () => {
    for (const b of boards) {
      for (const c of componentsIn(b.root))
        expect(c in Components || HARNESS.has(c), `${b.file}: ${c}`).toBe(true);
    }
  });

  it("every component has its Boards UI page: README with props, rules or behaviour, and stories", () => {
    for (const n of names) {
      const readme = readFileSync(join(COMPONENTS, n, "README.md"), "utf8");
      expect(readme.startsWith(`# ${n}\n`), n).toBe(true);
      expect(readme, n).toContain("## Props");
      expect(PREVIEW_META[n], `${n} in previewMeta.ts`).toBeDefined();
      expect(
        existsSync(join(COMPONENTS, n, `${n}.stories.tsx`)),
        `${n}/${n}.stories.tsx (its states, and its Boards UI preview)`,
      ).toBe(true);
      expect(Previews[n], `${n} preview`).toBeDefined();
      expect(n in Components, `${n} exported from components/index.ts`).toBe(true);
    }
    expect(Object.keys(PREVIEW_META).sort()).toEqual([...names].sort());
  });

  it("src/webview/tokens.css is the one generated from design/tokens.ts", () => {
    expect(readFileSync(join(ROOT, "src/webview/tokens.css"), "utf8")).toBe(webviewTokensCss());
  });

  it("src/webview/tailwind-theme.css is the one generated from design/tokens.ts", () => {
    expect(readFileSync(join(ROOT, "src/webview/tailwind-theme.css"), "utf8")).toBe(
      tailwindThemeCss(),
    );
  });

  it("sidebar boards come at 300 px only, one per process", () => {
    const widths = boards.filter((b) => b.sidebar).map((b) => b.w);
    expect(widths).toEqual([300, 300, 300]);
  });

  it("uses placeholder identities only", () => {
    const text =
      JSON.stringify(boards) + readFileSync(join(import.meta.dirname, "data.ts"), "utf8");
    expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
    expect(text.match(/User \d/g)?.every((u) => /User [1-9]/.test(u)) ?? true).toBe(true);
  });
});
