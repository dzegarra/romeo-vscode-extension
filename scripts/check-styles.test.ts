import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  compareBaseline,
  countsOf,
  loadTokens,
  lowerBaseline,
  scanCss,
  scanTsx,
} from "./check-styles.mjs";

const tokens = loadTokens();
const css = (text: string) => scanCss(text, tokens);
const tsx = (text: string, file = "src/webview/components/Foo/Foo.tsx") =>
  scanTsx(file, text, tokens);
const rules = (r: { findings: { rule: string }[] }) => r.findings.map((f) => f.rule);

describe("CSS rules", () => {
  it("flags literal lengths and names the nearest token", () => {
    const r = css(".a {\n  padding: 10px;\n}\n");
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ line: 2, rule: "css-length" });
    expect(r.findings[0]?.hint).toContain("var(--space-");
  });

  it("flags declarations in a one-line rule", () => {
    const r = css(".a { padding: 10px; margin: 0; font-size: 12px }\n");
    expect(r.findings.map((f) => f.rule)).toEqual(["css-length", "css-font"]);
  });

  it("allows 0, 1px, percentages, fr, tokens, calc over tokens and em letter-spacing", () => {
    const r = css(
      [
        ".a {",
        "  margin: 0;",
        "  border: 1px solid var(--border);",
        "  width: 50%;",
        "  grid-template-columns: 1fr 2fr;",
        "  gap: var(--space-2);",
        "  padding: calc(var(--space-2) + var(--space-1));",
        "  letter-spacing: 0.02em;",
        "}",
      ].join("\n"),
    );
    expect(r.findings).toEqual([]);
  });

  it("flags colours, font and line-height literals and radii", () => {
    const r = css(
      [
        ".a {",
        "  color: #fff;",
        "  background: rgba(0, 0, 0, 0.5);",
        "  font-size: 11.5px;",
        "  line-height: 1.4;",
        "  font: 500 12px/16px var(--font-sans);",
        "  border-radius: 5px;",
        "}",
      ].join("\n"),
    );
    expect(rules(r)).toEqual([
      "css-color",
      "css-color",
      "css-font",
      "css-font",
      "css-font",
      "css-radius",
    ]);
    expect(r.findings[5]?.hint).toContain("--radius-");
  });

  it("does not flag the font weight of the shorthand, tokens or selectors", () => {
    const r = css(
      "#abc { font: 600 var(--text-caption-size) / var(--text-caption-line) x; }\n.b {\n  font-size: inherit;\n  border-radius: var(--radius-sm);\n  border-radius: 0;\n}\n",
    );
    expect(r.findings).toEqual([]);
  });

  it("allows a line with style-ok and counts it", () => {
    const r = css(".a {\n  width: 37px; /* style-ok: grid from the model */\n}\n");
    expect(r.findings).toEqual([]);
    expect(r.allowed).toBe(1);
  });

  it("ignores comments, strings and url()", () => {
    const r = css(
      '/* padding: 10px; */\n.a {\n  content: "10px";\n  background: url(a.svg#x);\n}\n',
    );
    expect(r.findings).toEqual([]);
  });
});

describe("TSX rules", () => {
  it("flags raw controls with the catalogue replacement", () => {
    const r = tsx(
      "export const A = () => <div><button onClick={f}>x</button><input /><select /><textarea /></div>;",
    );
    expect(rules(r)).toEqual(["raw-control", "raw-control", "raw-control", "raw-control"]);
    expect(r.findings[0]?.hint).toContain("Button");
  });

  it("does not flag components, comments or the catalogue's own folders", () => {
    expect(tsx("const a = <Button />; // <button>\n").findings).toEqual([]);
    expect(
      tsx("const a = <button />;", "src/webview/components/Button/Button.tsx").findings,
    ).toEqual([]);
    expect(
      tsx("const a = <input />;", "src/webview/components/ui/input/input.tsx").findings,
    ).toEqual([]);
  });

  it("flags arbitrary values in class names", () => {
    const r = tsx(
      'const a = <div className="p-[10px] bg-[#fff] text-[11.5px] w-[var(--nope)] gap-[var(--space-2)] grid-cols-[1fr_auto]" />;',
    );
    expect(r.findings.map((f) => f.text)).toEqual([
      "p-[10px]",
      "bg-[#fff]",
      "text-[11.5px]",
      "w-[var(--nope)]",
    ]);
    expect(rules(r).every((x) => x === "class-arbitrary")).toBe(true);
  });

  it("flags spacing steps off the scale", () => {
    const r = tsx('const a = <div className="p-4 px-5 gap-x-7 md:mt-10 -m-2 p-6" />;');
    expect(r.findings.map((f) => f.text)).toEqual(["px-5", "gap-x-7", "mt-10"]);
    expect(rules(r).every((x) => x === "class-spacing")).toBe(true);
  });

  it("flags style literals but not runtime values", () => {
    const r = tsx(
      "const a = <div style={{ width: 120, padding: '10px', opacity: 0.5, height: h, margin: 0, left: `${x}px` }} />;",
    );
    expect(r.findings.map((f) => f.text)).toEqual(["width: 120", "padding: '10px'"]);
  });

  it("checks components/ui/ only for arbitrary colours", () => {
    const file = "src/webview/components/ui/button/button.tsx";
    const r = tsx(
      'const a = <button className="p-[10px] px-5 bg-[#fff]" style={{ width: 3 }} />;',
      file,
    );
    expect(r.findings.map((f) => f.text)).toEqual(["bg-[#fff]"]);
  });

  it("allows a line with style-ok", () => {
    const r = tsx("const a = <div style={{ width: 120 }} />; // style-ok: model value\n");
    expect(r.findings).toEqual([]);
    expect(r.allowed).toBe(1);
  });
});

const f = (rule: string, line = 1) => ({ line, rule, text: "x", hint: "h" });

describe("baseline rules", () => {
  const findings = new Map([["a.css", [f("css-length"), f("css-length", 2)]]]);

  it("passes when the counts match", () => {
    expect(compareBaseline(findings, { "a.css": { "css-length": 2 } })).toEqual([]);
  });

  it("fails when a file exceeds its count", () => {
    const p = compareBaseline(findings, { "a.css": { "css-length": 1 } });
    expect(p.join("\n")).toContain("css-length 2 > baseline 1");
  });

  it("fails for a new file with findings, and for a new rule in a known file", () => {
    expect(compareBaseline(findings, {}).join("\n")).toContain("New file with findings");
    expect(
      compareBaseline(new Map([["a.css", [f("css-color")]]]), {
        "a.css": { "css-length": 0 },
      }).join("\n"),
    ).toContain("css-color 1 > baseline 0");
  });

  it("fails on a stale count and on a migrated file left in the baseline", () => {
    expect(compareBaseline(findings, { "a.css": { "css-length": 5 } }).join("\n")).toContain(
      "higher than the real 2",
    );
    expect(compareBaseline(new Map(), { "gone.css": { "css-length": 1 } }).join("\n")).toContain(
      "gone.css",
    );
  });

  it("lowers the baseline and refuses to raise it", () => {
    expect(
      lowerBaseline(findings, { "a.css": { "css-length": 4 }, "b.css": { "css-color": 1 } }),
    ).toEqual({
      "a.css": { "css-length": 2 },
    });
    expect(() => lowerBaseline(findings, { "a.css": { "css-length": 1 } })).toThrow(/cannot grow/);
    expect(() => lowerBaseline(findings, {})).toThrow(/cannot grow/);
  });

  it("sorts the counts", () => {
    const m = new Map([
      ["b.css", [f("css-length")]],
      ["a.css", [f("css-font"), f("css-color")]],
    ]);
    expect(Object.keys(countsOf(m))).toEqual(["a.css", "b.css"]);
    expect(Object.keys(countsOf(m)["a.css"] ?? {})).toEqual(["css-color", "css-font"]);
  });
});

describe("command line", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const run = (root: string, ...args: string[]) =>
    spawnSync(
      process.execPath,
      [join(import.meta.dirname, "check-styles.mjs"), "--root", root, ...args],
      {
        encoding: "utf8",
      },
    );
  function fixture(files: Record<string, string>) {
    const root = mkdtempSync(join(tmpdir(), "check-styles-"));
    dirs.push(root);
    mkdirSync(join(root, "design"));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), text);
    }
    return root;
  }

  it("writes the baseline once, then only lowers it, and fails on drift", () => {
    const root = fixture({
      "src/webview/a/a.css": ".a {\n  padding: 10px;\n  margin: 7px;\n}\n",
      "src/webview/a/A.tsx": "export const A = () => <button />;\n",
    });
    expect(run(root).status).toBe(1);
    expect(run(root, "--write-baseline").status).toBe(0);
    const path = join(root, "design/style-baseline.json");
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({
      "src/webview/a/A.tsx": { "raw-control": 1 },
      "src/webview/a/a.css": { "css-length": 2 },
    });
    expect(run(root).status).toBe(0);

    writeFileSync(
      join(root, "src/webview/a/a.css"),
      ".a {\n  padding: 10px;\n  margin: 7px;\n  gap: 5px;\n}\n",
    );
    const bad = run(root);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("a.css:4");
    expect(run(root, "--write-baseline").status).toBe(1);

    writeFileSync(join(root, "src/webview/a/a.css"), ".a {\n  padding: 10px;\n}\n");
    expect(run(root).status).toBe(1);
    expect(run(root, "--write-baseline").status).toBe(0);
    expect(JSON.parse(readFileSync(path, "utf8"))["src/webview/a/a.css"]).toEqual({
      "css-length": 1,
    });
    expect(run(root).status).toBe(0);
  });
});
