// Checks docs/guide/settings.md against the settings of package.json.
// Each setting is a table row whose first cell is the id and whose third cell is the default, both in backticks:
//   | `romeo-azdo.example` | boolean | `true` | What it does. |
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const doc = readFileSync(join(root, "docs/guide/settings.md"), "utf8");

const blocks = [pkg.contributes?.configuration ?? []].flat();
const settings = new Map();
for (const block of blocks) {
  for (const [id, schema] of Object.entries(block.properties ?? {})) settings.set(id, schema);
}

const rows = new Map();
for (const line of doc.split("\n")) {
  const cells = line.split("|").map((c) => c.trim());
  const id = /^`(romeo-azdo\.[\w.]+)`$/.exec(cells[1] ?? "")?.[1];
  if (id) rows.set(id, cells[3] ?? "");
}

const problems = [];
for (const [id, schema] of settings) {
  if (!rows.has(id)) {
    problems.push(`Missing from the doc: ${id}`);
    continue;
  }
  const m = /^`(.*)`$/.exec(rows.get(id));
  let documented;
  try {
    if (!m) throw new Error("not in backticks");
    documented = JSON.parse(m[1]);
  } catch {
    problems.push(`${id}: the default column must be JSON in backticks, got ${rows.get(id)}`);
    continue;
  }
  if (!isDeepStrictEqual(documented, schema.default)) {
    problems.push(
      `${id}: documented default ${JSON.stringify(documented)}, package.json has ${JSON.stringify(schema.default)}`,
    );
  }
}
for (const id of new Set(doc.match(/romeo-azdo\.[A-Za-z][\w.]*[A-Za-z]/g))) {
  if (!settings.has(id)) problems.push(`The doc names a setting that does not exist: ${id}`);
}

// Every docs/guide link in a setting description must point to an existing page and heading.
const slug = (heading) =>
  heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
const anchorsOf = (text) => {
  const seen = new Map();
  const out = new Set();
  let fence = false;
  for (const line of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const m = !fence && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const base = slug(m[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
};
const descriptions = [];
const walk = (node, id) => {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, id));
  if (!node || typeof node !== "object") return;
  for (const key of ["description", "markdownDescription"]) {
    if (typeof node[key] === "string") descriptions.push([id, node[key]]);
  }
  for (const v of Object.values(node)) walk(v, id);
};
for (const [id, schema] of settings) walk(schema, id);
const linkRe = /\]\(([^)\s]*\/docs\/guide\/([^)\s#]+))(#[^)\s]*)?\)/g;
for (const [id, text] of descriptions) {
  for (const [, , page, hash] of text.matchAll(linkRe)) {
    const file = join(root, "docs/guide", page);
    if (!existsSync(file)) {
      problems.push(`${id}: links to docs/guide/${page}, which does not exist`);
    } else if (hash && !anchorsOf(readFileSync(file, "utf8")).has(hash.slice(1))) {
      problems.push(`${id}: links to ${page}${hash}, but that page has no such heading`);
    }
  }
}

if (problems.length) {
  console.error("The settings docs do not match package.json:");
  for (const p of new Set(problems)) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`settings.md matches package.json (${settings.size} settings).`);
