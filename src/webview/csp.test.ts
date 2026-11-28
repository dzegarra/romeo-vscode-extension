import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { shellHtml } from "../views/shell";

// The webviews run under a Content Security Policy without 'unsafe-inline' (docs/architecture.md,
// Webviews): VS Code silently drops inline style attributes and inline scripts there. Sizes and
// positions are set from the script (React's `style` prop, element.style), never as markup.

const WEBVIEW = import.meta.dirname;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("webviews with a strict Content Security Policy", () => {
  it.each(sources(WEBVIEW).map((p) => relative(WEBVIEW, p)))(
    "%s writes no inline style attribute or handler",
    (file) => {
      const text = readFileSync(join(WEBVIEW, file), "utf8");
      expect(text).not.toMatch(/\sstyle=["']/);
      expect(text).not.toMatch(/\son[a-z]+=["']/);
      expect(text).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=/);
    },
  );

  it("the page shell has the strict policy and no inline script or style", () => {
    const html = shellHtml(
      "vscode-webview://x",
      (f) => `vscode-webview://x/${f}`,
    );
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(html).not.toMatch(/<script>[\s\S]*?<\/script>|<style>|\sstyle=/);
  });

  it("hands the page data attributes on the root, as plain text (014 T040)", () => {
    const html = shellHtml("x", (f) => f, "timeline", {
      "label-width": '42"><b',
    });
    expect(html).toContain('<div id="root" data-label-width="42b"></div>');
  });
});
