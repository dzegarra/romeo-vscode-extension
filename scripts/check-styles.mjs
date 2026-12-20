// Style guard (spec 057, FR-008–FR-011): finds raw controls and literal values in the webview code and
// compares them with design/style-baseline.json, a per-file count of known findings that only shrinks.
//   node scripts/check-styles.mjs                    check against the baseline
//   node scripts/check-styles.mjs --write-baseline   create the baseline (first run) or lower it
//   --root <dir> and --baseline <file> point it at another tree (tests).
// A line that ends with `style-ok: <reason>` is allowed (runtime-like constants only); it is counted in the summary.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEBVIEW = "src/webview";
/** Component folders that may draw raw controls: the catalogue's own files and baby-ui's source. */
const CATALOGUE_DIRS = [
  "src/webview/components/ui/",
  "src/webview/components/Button/",
  "src/webview/components/Badge/",
  "src/webview/components/Chip/",
  "src/webview/components/TextField/",
  "src/webview/components/Select/",
  "src/webview/components/Menu/",
  "src/webview/components/Tabs/",
  "src/webview/lib/",
];
const UI_DIR = "src/webview/components/ui/";
const SPACING_STEPS = new Set(["0", "0.5", "1", "1.5", "2", "3", "4", "6"]);
const CONTROL_HINT = {
  button: "the Button component (components/Button)",
  input: "TextField, or Checkbox / Switch (components/TextField)",
  select: "the Select component (components/Select)",
  textarea: "TextField (components/TextField)",
};

// ---------------------------------------------------------------- tokens (for hints and allowed vars)

export function loadTokens(root = SCRIPT_ROOT) {
  const ts = readFileSync(join(root, "design/tokens.ts"), "utf8");
  const px = (name, prefix) =>
    [...ts.matchAll(/\{\s*name:\s*"([\w.-]+)",\s*value:\s*"([\d.]+)px"/g)]
      .filter((m) => m[1].startsWith(prefix))
      .map((m) => ({ name: m[1], px: Number(m[2]) }));
  const type = [...ts.matchAll(/name:\s*"(\w+)",\s*size:\s*"([\d.]+)px"/g)].map((m) => ({
    name: m[1],
    px: Number(m[2]),
  }));
  // tailwind-theme.css is generated from the same tokens (--text-badge--letter-spacing...).
  const theme = join(root, "src/webview/tailwind-theme.css");
  const css =
    readFileSync(join(root, "src/webview/tokens.css"), "utf8") +
    (existsSync(theme) ? readFileSync(theme, "utf8") : "");
  const vars = new Set([...css.matchAll(/--([\w\\.-]+)\s*:/g)].map((m) => m[1].replace(/\\/g, "")));
  return { space: px("space", "space-"), radius: px("radius", "radius-"), type, vars };
}

function nearest(list, value) {
  return list.reduce((a, b) => (Math.abs(b.px - value) < Math.abs(a.px - value) ? b : a));
}

function lengthHint(tokens, rule, value) {
  if (rule === "css-radius") {
    const t = nearest(tokens.radius, value);
    return `use var(--${t.name}) (${t.px}px)`;
  }
  if (rule === "css-font") {
    const t = nearest(tokens.type, value);
    return `use the --text-${t.name}-size / -line tokens (${t.px}px)`;
  }
  const t = nearest(tokens.space, value);
  return `use var(--${t.name}) (${t.px}px)`;
}

// ---------------------------------------------------------------- CSS

const stripCssNoise = (s) =>
  s
    .replace(/\/\*.*?\*\//g, " ")
    .replace(/url\([^)]*\)/g, "url()")
    .replace(/"[^"]*"|'[^']*'/g, '""');
const LENGTH = /(?<![\w#.-])(-?\d*\.?\d+)(px|rem|em|pt|ch)\b/g;
const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g;

/** Findings of one CSS file: [{ line, rule, text, hint }]. */
export function scanCss(text, tokens = loadTokens()) {
  const findings = [];
  let allowed = 0;
  const lines = text.split("\n");
  let inComment = false;
  lines.forEach((raw, i) => {
    let line = raw;
    if (inComment) {
      const end = line.indexOf("*/");
      if (end < 0) return;
      line = line.slice(end + 2);
      inComment = false;
    }
    if (/style-ok:/.test(raw)) {
      if (/^\s*[-\w]+\s*:/.test(line)) allowed++;
      return;
    }
    line = stripCssNoise(line);
    if (line.includes("/*")) {
      inComment = true;
      line = line.slice(0, line.indexOf("/*"));
    }
    function checkDecl(seg) {
      const decl = /^\s*([-\w]+)\s*:\s*(.*)$/.exec(seg);
      if (!decl || /^\s*@/.test(seg)) return;
      const [, prop, value] = decl;
      const add = (rule, hint) => findings.push({ line: i + 1, rule, text: raw.trim(), hint });
      if (COLOR.test(value))
        add("css-color", "use a colour token (var(--...)) from design/tokens.ts");
      COLOR.lastIndex = 0;
      const isRadius = /^border(-[a-z]+)*-radius$/.test(prop);
      const isFont = prop === "font" || prop === "font-size" || prop === "line-height";
      if (isFont) {
        const bare = value.replace(/var\([^)]*\)/g, "");
        // In the `font` shorthand a bare number is the weight; only a length is a literal size.
        const lit = (
          prop === "font"
            ? /(?<![\w#.-])\d*\.?\d+(px|rem|em|pt)\b/
            : /(?<![\w#.-])\d*\.?\d+(px|rem|em|pt)?\b/
        ).exec(bare);
        if (lit && !/^(?:\s|-)*0$/.test(lit[0])) {
          const px = /([\d.]+)px/.exec(value)?.[1];
          add(
            "css-font",
            px
              ? lengthHint(tokens, "css-font", Number(px))
              : "use the --text-*-size / -line tokens",
          );
        }
        return;
      }
      const noVar = value.replace(/var\([^)]*\)/g, "");
      for (const m of noVar.matchAll(LENGTH)) {
        const n = Number(m[1]);
        const unit = m[2];
        if (n === 0) continue;
        if (unit === "px" && n === 1 && !isRadius) continue;
        if (unit === "em" && prop === "letter-spacing") continue;
        const rule = isRadius ? "css-radius" : "css-length";
        add(
          rule,
          unit === "px" ? lengthHint(tokens, rule, n) : "use a --space-* / --radius-* token",
        );
        break;
      }
    }
    // A line may hold a whole rule (`.x { padding: 10px; }`): check each segment between { ; }.
    for (const seg of line.split(/[{};]/)) checkDecl(seg);
  });
  return { findings, allowed };
}

// ---------------------------------------------------------------- TSX

const lineOf = (text, index) => text.slice(0, index).split("\n").length;
const NON_LENGTH_PROPS = new Set([
  "opacity",
  "zIndex",
  "flex",
  "flexGrow",
  "flexShrink",
  "order",
  "fontWeight",
  "lineHeight",
  "gridColumn",
  "gridRow",
  "scale",
  "aspectRatio",
  "columnCount",
  "zoom",
]);

function nearestStep(step) {
  const n = Number(step);
  const steps = [...SPACING_STEPS].map(Number);
  const best = steps.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  return `use ${best} (steps: ${[...SPACING_STEPS].join(", ")})`;
}

/** Findings of one TSX file. `file` is the repo-relative path with `/`. */
export function scanTsx(file, text, tokens = loadTokens()) {
  const findings = [];
  let allowed = 0;
  const isUi = file.startsWith(UI_DIR);
  const lines = text.split("\n");
  const okLine = new Set();
  lines.forEach((l, i) => {
    if (/style-ok:/.test(l)) okLine.add(i + 1);
  });
  const add = (index, rule, found, hint) => {
    const line = lineOf(text, index);
    if (okLine.has(line)) {
      allowed++;
      return;
    }
    findings.push({ line, rule, text: found.trim().slice(0, 120), hint });
  };
  // Comments never count: blank them out with the same length so indexes stay valid.
  const code = text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p) => p + " ".repeat(m.length - p.length));

  if (!CATALOGUE_DIRS.some((d) => file.startsWith(d))) {
    for (const m of code.matchAll(/<(button|input|select|textarea)(?=[\s>/])/g)) {
      add(m.index, "raw-control", `<${m[1]}>`, `use ${CONTROL_HINT[m[1]]}`);
    }
  }

  // Class strings: arbitrary values and spacing steps off the scale.
  for (const s of code.matchAll(/"([^"\\\n]*)"|'([^'\\\n]*)'|`([^`\\]*)`/g)) {
    const body = s[1] ?? s[2] ?? s[3];
    const base = s.index + 1;
    for (const m of body.matchAll(/(?<=^|[\s:])(-?[a-z][\w-]*?)-\[([^\]\s]+)\]/g)) {
      const v = m[2];
      const isColor = /^#[0-9a-fA-F]{3,8}$|^(?:rgba?|hsla?)\(|^color:#/.test(v);
      if (isUi && !isColor) continue;
      const isLength =
        /^-?[\d.]+(px|rem|em|ch|pt|vh|vw)$/.test(v) || /calc\(.*\d(px|rem|em)/.test(v);
      const varName = /^(?:\w+:)?var\(--([\w\\.-]+)/.exec(v)?.[1];
      const badVar = varName !== undefined && !tokens.vars.has(varName.replace(/\\/g, ""));
      if (isColor || isLength || badVar) {
        const hint = isColor
          ? "use a colour token class (bg-primary, text-foreground...)"
          : isLength
            ? "use a spacing, radius or text step of the theme instead of an arbitrary length"
            : "use a token from design/tokens.ts";
        add(base + m.index, "class-arbitrary", m[0], hint);
      }
    }
    if (isUi) continue;
    for (const m of body.matchAll(
      /(?<=^|[\s:])-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])-(\d+(?:\.\d+)?)(?![\w.[-])/g,
    )) {
      if (SPACING_STEPS.has(m[1])) continue;
      add(base + m.index, "class-spacing", m[0], nearestStep(m[1]));
    }
  }

  // style={{ ... }} literal lengths.
  if (!isUi) {
    for (const s of code.matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
      for (const p of s[1].matchAll(
        /(\w+)\s*:\s*(-?\d*\.?\d+|"-?[\d.]+(?:px|rem|em)"|'-?[\d.]+(?:px|rem|em)')\s*(?:,|$)/g,
      )) {
        const n = Number(p[2].replace(/[^\d.-]/g, ""));
        if (NON_LENGTH_PROPS.has(p[1]) || n === 0) continue;
        const t = nearest(tokens.space, n);
        add(
          s.index,
          "style-literal",
          `${p[1]}: ${p[2]}`,
          `pass it through a CSS variable, or use var(--${t.name}) (${t.px}px)`,
        );
      }
    }
  }
  return { findings, allowed };
}

// ---------------------------------------------------------------- repository scan

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** { findings: Map<file, finding[]>, allowed } over src/webview of `root`. */
export function scanRepo(root = SCRIPT_ROOT, tokens = loadTokens()) {
  const base = join(root, WEBVIEW);
  const findings = new Map();
  let allowed = 0;
  if (!existsSync(base)) return { findings, allowed };
  for (const abs of walk(base).sort((a, b) => (a < b ? -1 : 1))) {
    const file = relative(root, abs).split("\\").join("/");
    const name = file.slice(file.lastIndexOf("/") + 1);
    let result;
    if (name.endsWith(".tsx")) {
      if (/\.(stories|test|browser\.test)\.tsx$/.test(name)) continue;
      result = scanTsx(file, readFileSync(abs, "utf8"), tokens);
    } else if (name.endsWith(".css")) {
      if (["tokens.css", "tailwind.css", "tailwind-theme.css"].includes(name)) continue;
      result = scanCss(readFileSync(abs, "utf8"), tokens);
    } else continue;
    allowed += result.allowed;
    if (result.findings.length) findings.set(file, result.findings);
  }
  return { findings, allowed };
}

// ---------------------------------------------------------------- baseline

export function countsOf(findings) {
  const out = {};
  for (const [file, list] of [...findings].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const c = {};
    for (const f of list) c[f.rule] = (c[f.rule] ?? 0) + 1;
    out[file] = Object.fromEntries(Object.entries(c).sort(([a], [b]) => (a < b ? -1 : 1)));
  }
  return out;
}

/** Problems of `findings` against `baseline` (the three rules of FR-010), as lines of text. */
export function compareBaseline(findings, baseline) {
  const problems = [];
  const show = (file, f) => `${file}:${f.line}: ${f.rule}: ${f.text}\n    -> ${f.hint}`;
  for (const [file, list] of findings) {
    const known = baseline[file];
    if (!known) {
      problems.push(`New file with findings (not in the baseline): ${file}`);
      for (const f of list) problems.push(`  ${show(file, f)}`);
      continue;
    }
    const rules = new Set(list.map((f) => f.rule));
    for (const rule of rules) {
      const n = list.filter((f) => f.rule === rule).length;
      const max = known[rule] ?? 0;
      if (n > max) {
        problems.push(`${file}: ${rule} ${n} > baseline ${max}; fix the new ones (all are listed)`);
        for (const f of list.filter((x) => x.rule === rule)) problems.push(`  ${show(file, f)}`);
      }
    }
  }
  for (const [file, known] of Object.entries(baseline)) {
    const list = findings.get(file) ?? [];
    for (const [rule, max] of Object.entries(known)) {
      const n = list.filter((f) => f.rule === rule).length;
      if (n < max) {
        problems.push(
          `${file}: ${rule} baseline ${max} is higher than the real ${n}; lower it with --write-baseline`,
        );
      }
    }
  }
  return problems;
}

/** The baseline after a write: lowered to the real counts. Throws if a count would go up. */
export function lowerBaseline(findings, baseline) {
  const real = countsOf(findings);
  const next = {};
  for (const [file, rules] of Object.entries(real)) {
    for (const [rule, n] of Object.entries(rules)) {
      const max = baseline[file]?.[rule] ?? 0;
      if (n > max)
        throw new Error(`${file}: ${rule} ${n} > baseline ${max}; the baseline cannot grow`);
      (next[file] ??= {})[rule] = n;
    }
  }
  return next;
}

// ---------------------------------------------------------------- main

function main(argv) {
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const root = opt("--root") ?? SCRIPT_ROOT;
  const baselinePath = opt("--baseline") ?? join(root, "design/style-baseline.json");
  const { findings, allowed } = scanRepo(root);
  const total = [...findings.values()].reduce((n, l) => n + l.length, 0);
  const exists = existsSync(baselinePath);
  const baseline = exists ? JSON.parse(readFileSync(baselinePath, "utf8")) : {};

  if (argv.includes("--write-baseline")) {
    const next = exists ? lowerBaseline(findings, baseline) : countsOf(findings);
    writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`Baseline written: ${Object.keys(next).length} files, ${total} findings.`);
    return 0;
  }

  const problems = compareBaseline(findings, baseline);
  if (problems.length) {
    console.error(problems.join("\n"));
    console.error(
      `\ncheck-styles: ${problems.length} problem lines; ${total} findings, ${allowed} style-ok.`,
    );
    return 1;
  }
  console.log(`check-styles: ok (${total} findings in the baseline, ${allowed} style-ok).`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
