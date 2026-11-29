// Checks docs/guide/settings.md against the settings of package.json.
// Each setting is a table row whose first cell is the id and whose third cell is the default, both in backticks:
//   | `romeo-azdo.example` | boolean | `true` | What it does. |
import { readFileSync } from "node:fs";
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

if (problems.length) {
  console.error("settings.md does not match package.json:");
  for (const p of new Set(problems)) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`settings.md matches package.json (${settings.size} settings).`);
