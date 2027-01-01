// Builds everything the design artifacts need from the one source (the components in
// src/webview/components, design/tokens.ts, design/data.ts, design/canvas.ts):
//
//   design/out/bundle/            the Boards UI bundle (Vite)
//   design/out/ds/project/        the files of the "Boards UI" design system
//   design/out/canvas/project/    the boards and the index of the "Sprint sidebar" canvas
//   design/out/local/             the same boards mounted with React, for local renders
//   src/webview/tokens.css        the webview's tokens over the user's VS Code theme
//   src/webview/tailwind-theme.css  the same tokens as Tailwind's theme
//
// Usage: node design/scripts/build.ts [--canvas-index <canvas.json read from the canvas>]
// Publishing is done by hand after a review (see design/README.md).

import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { type Board, type Child, type Note, buildBoards } from "../canvas.ts";
import { PREVIEW_META } from "../previewMeta.ts";
import {
  BASE,
  LAYERS,
  NAME,
  NAMESPACE,
  themeCss,
  tailwindThemeCss,
  tokensJson,
  webviewTokensCss,
} from "../tokens.ts";

const DESIGN = fileURLToPath(new URL("..", import.meta.url));
const ROOT = join(DESIGN, "..");
const OUT = join(DESIGN, "out");
const COMPONENTS = join(ROOT, "src/webview/components");
export const DS_URL = "https://claude.ai/artifact/P5bjAEWMJHGj9TurJDdphC";
export const DS_FOLDER = "boardsui";

const FONT_LINK =
  '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;600&amp;family=Space+Grotesk:wght@500;600;700&amp;display=swap" rel="stylesheet">';

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const UNITLESS = new Set([
  "flex",
  "opacity",
  "fontWeight",
  "zIndex",
  "lineHeight",
  "flexGrow",
  "flexShrink",
]);

export function styleText(style: Record<string, string | number> = {}): string {
  return Object.entries(style)
    .map(([k, v]) => `${kebab(k)}: ${typeof v === "number" && !UNITLESS.has(k) ? `${v}px` : v}`)
    .join("; ");
}

// ---------------------------------------------------------------- canvas boards (.dc.html)

/** The board tree as `.dc.html` markup: components become `x-import`s, non-string props holes. */
export function toDc(node: Child, vals: Record<string, unknown>): string {
  if (typeof node === "string") return esc(node);
  const kids = (node.children ?? []).map((k) => toDc(k, vals)).join("");
  if (node.tag) return `<${node.tag} style="${esc(styleText(node.style))}">${kids}</${node.tag}>`;
  const attrs = Object.entries(node.props ?? {})
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => {
      if (typeof v === "string") return ` ${kebab(k)}="${esc(v)}"`;
      const key = `v${Object.keys(vals).length}`;
      vals[key] = v;
      return ` ${kebab(k)}="{{${key}}}"`;
    })
    .join("");
  return `<x-import component-from-global-scope="${NAMESPACE}.${node.component}"${attrs}>${kids}</x-import>`;
}

export function dcFile(board: Board): string {
  const vals: Record<string, unknown> = {};
  const body = toDc(board.root, vals);
  const json = JSON.stringify(vals).replaceAll("</", "<\\/");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(board.title)}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/${DS_FOLDER}/components/bundle.css">
<script src="ds/${DS_FOLDER}/components/bundle.js"></script>
</head>
<body>
<x-dc>
<helmet>
${FONT_LINK}
<style>
body{margin:0}
</style>
</helmet>
<div style="width: ${board.w}px; height: ${board.h}px; overflow: hidden; background: #1e1e22">
${body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${board.w},"height":${board.h}}}'>
class Component extends DCLogic {
renderVals() {
return ${json};
}
}
</script>
</body>
</html>
`;
}

interface CanvasIndex {
  boards?: Record<string, unknown>;
  order?: string[];
  notes?: Record<string, unknown>;
  pages?: { id: string; name: string }[];
  [k: string]: unknown;
}

export function canvasIndex(
  old: CanvasIndex,
  boards: Board[],
  notes: Record<string, Note>,
): CanvasIndex {
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const keptNotes = Object.fromEntries(
    Object.entries(old.notes ?? {}).filter(([k]) => !(k in notes) && !k.startsWith("row-")),
  );
  const order = ["Main.dc.html", ...boards.map((b) => b.file).filter((f) => f !== "Main.dc.html")];
  return {
    v: 3,
    createdOnFiles: { v: 1, at: now },
    title: "Sprint sidebar",
    launch: { view: "canvas", page: "boards" },
    ...old,
    pages: [
      { id: "boards", name: "Sprint sidebar" },
      { id: "explorations", name: "Explorations" },
    ],
    boards: Object.fromEntries(
      boards.map((b) => [
        b.file,
        { x: b.x, y: b.y, w: b.w, h: b.h, title: b.title, page: b.page ?? "boards" },
      ]),
    ),
    order,
    notes: {
      ...keptNotes,
      ...Object.fromEntries(
        Object.entries(notes).map(([k, n]) => [k, { ...n, page: n.page ?? "boards" }]),
      ),
    },
  };
}

// ---------------------------------------------------------------- local renders

function localFile(board: Board): string {
  return `<!doctype html><html><head><meta charset="utf-8">${FONT_LINK}
<link rel="stylesheet" href="../ds/project/components/bundle.css">
<script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script>
<script src="../ds/project/components/bundle.js"></script>
<style>body{margin:0;background:#1e1e22}</style></head><body>
<div id="board" data-sidebar="${board.sidebar ? "yes" : "no"}" style="width:${board.w}px;height:${board.h}px;overflow:hidden"></div>
<script>
const tree = ${JSON.stringify(board.root).replaceAll("</", "<\\/")};
const kebab = (s) => s.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
function r(n) {
  if (typeof n === "string") return n;
  const kids = (n.children || []).map(r);
  if (n.tag) return React.createElement(n.tag, { style: n.style }, ...kids);
  return React.createElement(BoardsUI[n.component], n.props || {}, ...kids);
}
ReactDOM.createRoot(document.getElementById("board")).render(r(tree));
</script></body></html>
`;
}

// ---------------------------------------------------------------- design system files

const BABY_UI_DIRS = new Set(["ui", "text"]);

function componentNames(): string[] {
  return (
    readdirSync(COMPONENTS, { withFileTypes: true })
      // `ui` and `text` hold baby-ui's source (057), not components of ours.
      .filter((d) => d.isDirectory() && !BABY_UI_DIRS.has(d.name))
      .map((d) => d.name)
      .sort()
  );
}

function previewFile(name: string): string {
  const meta = PREVIEW_META[name];
  if (!meta)
    throw new Error(
      `No preview for ${name}: add it to design/previews.tsx and design/previewMeta.ts`,
    );
  const width = meta.width ?? 300;
  return `<!-- @dsCard group="${meta.group}" height=${meta.height} -->
<!doctype html><html><head><meta charset="utf-8">${FONT_LINK}</head>
<body style="margin:0;background:var(--bg);color:var(--fg);font-family:var(--font-sans)"><div id="root" style="width:${width}px"></div>
<script>
(function mount() {
  if (!window.${NAMESPACE} || !window.ReactDOM) return setTimeout(mount, 20);
  ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(${NAMESPACE}.Previews.${name}));
})();
</script></body></html>
`;
}

function readme(): string {
  const base = BASE.map((b) => `| \`${b.name}\` | \`var(${b.variable})\` | ${b.usage} |`).join(
    "\n",
  );
  const layers = LAYERS.map(
    (l) =>
      `| \`${l.name}\` | \`${l.under}\` + ${l.percent}% \`${l.over}\` | \`${l.hc}\` | ${l.usage} |`,
  ).join("\n");
  return readFileSync(join(DESIGN, "system/README.md"), "utf8")
    .replace("{{BASE_ROWS}}", base)
    .replace("{{LAYER_ROWS}}", layers);
}

function designSystemIndex(note: string): unknown {
  return {
    v: 3,
    layout: "files",
    createdOnFiles: { v: 1, at: "2026-11-14T23:41:05Z" },
    title: NAME,
    namespace: NAMESPACE,
    libraries: [
      { name: "react", version: "18" },
      { name: "react-dom", version: "18" },
    ],
    sections: {},
    groups: [],
    assetGroups: {},
    blobs: {},
    docs: { sections: [] },
    lastChange: {
      by: "Claude",
      at: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
      via: "Claude Code",
      note,
    },
  };
}

// ---------------------------------------------------------------- main

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const indexArg = args.indexOf("--canvas-index");
  const oldIndex: CanvasIndex =
    indexArg >= 0
      ? (JSON.parse(readFileSync(args[indexArg + 1] ?? "", "utf8")) as CanvasIndex)
      : {};

  rmSync(OUT, { recursive: true, force: true });
  await build({ configFile: join(DESIGN, "vite.bundle.mts") });

  write(join(ROOT, "src/webview/tokens.css"), webviewTokensCss());
  write(join(ROOT, "src/webview/tailwind-theme.css"), tailwindThemeCss());

  const ds = join(OUT, "ds/project");
  write(join(ds, "tokens.json"), `${JSON.stringify(tokensJson(), null, 2)}\n`);
  write(join(ds, "README.md"), readme());
  write(join(ds, "components/bundle.js"), readFileSync(join(OUT, "bundle/bundle.js"), "utf8"));
  write(
    join(ds, "components/bundle.css"),
    `/* ${NAME}: theme classes, then the components' styles. Built from the extension's code. */\n${themeCss()}\n${readFileSync(join(OUT, "bundle/bundle.css"), "utf8")}`,
  );
  for (const name of componentNames()) {
    write(
      join(ds, `components/${name}/README.md`),
      readFileSync(join(COMPONENTS, name, "README.md"), "utf8"),
    );
    write(join(ds, `components/${name}/preview.html`), previewFile(name));
  }
  write(
    join(ds, "components/Cover/preview.html"),
    readFileSync(join(DESIGN, "system/cover.html"), "utf8"),
  );
  write(
    join(ds, "design-system.json"),
    `${JSON.stringify(designSystemIndex("Components built from the extension's code (one copy): bundle, previews and pages; SearchField, FilterChip, FilterPanel and DensityToggle added, WorkItemCard compact density (010 story 4)."), null, 2)}\n`,
  );

  const { boards, notes } = buildBoards();
  const canvas = join(OUT, "canvas/project");
  for (const b of boards) write(join(canvas, b.file), dcFile(b));
  write(
    join(canvas, "canvas.json"),
    `${JSON.stringify(canvasIndex(oldIndex, boards, notes), null, 2)}\n`,
  );

  const local = join(OUT, "local");
  mkdirSync(join(local, "vendor"), { recursive: true });
  copyFileSync(
    join(ROOT, "node_modules/react/umd/react.production.min.js"),
    join(local, "vendor/react.js"),
  );
  copyFileSync(
    join(ROOT, "node_modules/react-dom/umd/react-dom.production.min.js"),
    join(local, "vendor/react-dom.js"),
  );
  for (const b of boards) write(join(local, b.file.replace(".dc.html", ".html")), localFile(b));
  for (const name of componentNames()) {
    const page = previewFile(name)
      .replace(/^<!--.*-->\n/, "")
      .replace(
        "</head>",
        `<link rel="stylesheet" href="../ds/project/components/bundle.css"><script src="vendor/react.js"></script><script src="vendor/react-dom.js"></script><script src="../ds/project/components/bundle.js"></script></head>`,
      )
      .replace("<body ", '<body class="bu-theme-dark" ');
    write(join(local, `preview-${name}.html`), page);
  }
  console.log(`${boards.length} boards, ${componentNames().length} components → ${OUT}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
