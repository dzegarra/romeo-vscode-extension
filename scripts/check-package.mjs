// Checks what `vsce` would ship (run after `npm run build`): every relative require/import in a
// shipped dist/*.js must point at a shipped file, and nothing unexpected may be shipped.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const allowed = [
  /^dist\/extension\.js$/,
  /^dist\/webview\/.+/,
  /^media\/.+/,
  /^(package\.json|README\.md|LICENSE|CHANGELOG\.md|THIRD_PARTY_NOTICES\.md)$/,
];
const required = [
  "dist/extension.js",
  ...["myWork", "details", "timeline", "glossary"].flatMap((p) => [
    `dist/webview/${p}.js`,
    `dist/webview/${p}.css`,
  ]),
  "package.json",
  "README.md",
  "LICENSE",
  "CHANGELOG.md",
  "THIRD_PARTY_NOTICES.md",
  "media/icon.png",
  "media/boards.svg",
];
const forbidden = [/\.map$/, /(^|\/)\.env(\..*)?$/];

// vsce's own script through Node, not `npx`: on Windows `npx` is `npx.cmd`, which execFile cannot run.
const vsce = join(root, "node_modules", "@vscode", "vsce", "vsce");
const listing = execFileSync(process.execPath, [vsce, "ls", "--no-dependencies"], {
  cwd: root,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
});
const shipped = listing
  .split("\n")
  .map((l) => l.trim())
  .filter(Boolean);
const shippedSet = new Set(shipped);
const problems = [];

for (const f of shipped) {
  if (forbidden.some((r) => r.test(f))) problems.push(`Forbidden file shipped: ${f}`);
  else if (!allowed.some((r) => r.test(f))) problems.push(`Unexpected file shipped: ${f}`);
}

for (const f of required) {
  if (!shippedSet.has(f)) problems.push(`Missing file (run the build first): ${f}`);
}

// Comments are scanned too: stripping them by pattern would also drop code after a "/*" in a string
// (globs), and a false alarm is better than a missing file.
const specRe =
  /(?:\brequire\s*\(|\bimport\s*\(|\bimport\s+(?:[\w*{}\s,$]+\s+from\s+)?|\bexport\s+(?:\*|\{[^}]*\})\s+from\s+)\s*(["'])(\.{1,2}\/[^"'\n]*)\1/g;

for (const f of shipped.filter((p) => /^dist\/.*\.js$/.test(p))) {
  const path = join(root, f);
  if (!existsSync(path)) {
    problems.push(`Shipped file is missing on disk (run the build first): ${f}`);
    continue;
  }
  const src = readFileSync(path, "utf8");
  for (const m of src.matchAll(specRe)) {
    // A doc-comment line (`* import … from './X'` in a library's JSDoc) loads nothing.
    const lineStart = src.lastIndexOf("\n", m.index) + 1;
    if (/^\s*(\*|\/\/)/.test(src.slice(lineStart, m.index))) continue;
    const target = posix.normalize(posix.join(posix.dirname(f), m[2]));
    if (!shippedSet.has(target)) {
      problems.push(`${f} loads "${m[2]}" (${target}), which is not shipped`);
    }
  }
}

if (problems.length > 0) {
  console.error(
    "check:package failed:\n" + [...new Set(problems)].map((p) => "  - " + p).join("\n"),
  );
  process.exit(1);
}
console.log(`check:package ok (${shipped.length} files shipped)`);
