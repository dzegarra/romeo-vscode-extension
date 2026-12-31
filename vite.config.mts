import { builtinModules } from "node:module";
import { defineConfig } from "vitest/config";
import { bundledModules } from "./scripts/bundled-modules-plugin.mts";
import { reactCompiler } from "./scripts/react-compiler-plugin.mts";
import { webviewAlias } from "./scripts/webview-alias.mts";
import { scopedName } from "./design/scripts/cssNames.ts";
import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";

// The browser tests use Playwright's own Chromium (`npx playwright install chromium`, again after a
// Playwright update): package-lock.json pins its version, so every computer draws the same pixels. An
// installed Chrome does not: versions 145 and 159 smooth small circles differently. CHROME_PATH
// overrides it. `--disable-lcd-text`: grey text anti-aliasing on every machine, so the pixel baselines
// do not depend on the desktop's fontconfig (Ubuntu 26.04 turns on coloured subpixel text, which
// changes every glyph).
const chrome = process.env["CHROME_PATH"];

// No prewarm: Vitest would start a Chrome with every run, even one of unit tests only, or one that
// waits for its turn (scripts/test-lock.mts).
const chromium = {
  ...playwright({
    launchOptions: {
      // The full Chromium, not the "headless shell" Playwright takes by default for headless runs: the
      // shell spaces text differently from a real Chrome.
      ...(chrome ? { executablePath: chrome } : { channel: "chromium" }),
      args: ["--disable-lcd-text"],
    },
  }),
  prewarm: undefined,
};

// Tests run in UTC, as on CI: dates in golden files and screenshots do not depend on the machine.
process.env["TZ"] = "UTC";

// One config for the extension bundle (vite build) and the tests (vitest).
// The bundle is CommonJS for the Node of VS Code 1.95 (Node 20); `vscode` is
// provided by the host, Node built-ins stay external, every other dependency is bundled.
export default defineConfig(({ mode }) => ({
  plugins: [bundledModules("extension"), reactCompiler()],
  resolve: { alias: webviewAlias },
  build: {
    ssr: "src/extension.ts",
    outDir: "dist",
    emptyOutDir: true,
    target: "node20",
    chunkSizeWarningLimit: 3000,
    reportCompressedSize: false,
    sourcemap: mode !== "production" ? true : "hidden",
    minify: false,
    rolldownOptions: {
      external: ["vscode", ...builtinModules, /^node:/],
      output: {
        format: "cjs",
        entryFileNames: "extension.js",
        // One self-contained file: .vscodeignore ships only dist/extension.js (cacache imports p-map dynamically).
        codeSplitting: false,
      },
    },
  },
  ssr: {
    noExternal: true,
    target: "node",
  },
  css: { modules: { generateScopedName: scopedName } },
  // Found only once the compiled webview code runs: listed so Vite does not re-optimize and reload
  // the browser tests in the middle of a run.
  optimizeDeps: { include: ["motion/react-sync"] },
  test: {
    // What makes `--changed` run every test. Not package.json (Vitest's default): a setting or a
    // script edited there is no reason to run them all; a changed dependency also changes the lock file.
    forceRerunTriggers: ["**/package-lock.json", "**/{vitest,vite}.config.*"],
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          // The default is every core but one, for each run: agents test in parallel on one computer.
          ...(process.env["CI"] === undefined ? { maxWorkers: 6 } : {}),
          include: [
            "src/**/*.test.{ts,tsx}",
            "test/**/*.test.ts",
            "design/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
          exclude: ["**/*.browser.test.{ts,tsx}", "**/node_modules/**"],
        },
      },
      {
        extends: true,
        // Whether the run is on CI (the pixel baselines are skipped there).
        define: { __IN_CI__: JSON.stringify(process.env["CI"] !== undefined) },
        // Tailwind classes (components over baby-ui) need their CSS in the page, as in the webview build.
        plugins: [tailwindcss()],
        test: {
          // The webview pages in a real Chromium (004 T016).
          name: "browser",
          // Its own group: its worker count differs from the unit project's (vitest refuses otherwise).
          // One browser worker at a time in this project and in stories: two ran out of memory locally.
          sequence: { groupOrder: 1 },
          globalSetup: ["scripts/test-lock.mts"],
          include: ["src/webview/**/*.browser.test.tsx"],
          setupFiles: ["src/webview/testing/browserSetup.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: chromium,
            instances: [{ browser: "chromium", maxWorkers: 1 }],
          },
        },
      },
      {
        extends: true,
        // Every story renders in a real Chromium, with the theme of .storybook/preview.tsx (applied by
        // the add-on), and its play function runs.
        plugins: [storybookTest({ configDir: ".storybook" })],
        test: {
          name: "stories",
          sequence: { groupOrder: 2 },
          globalSetup: ["scripts/test-lock.mts"],
          browser: {
            enabled: true,
            headless: true,
            provider: chromium,
            instances: [{ browser: "chromium", maxWorkers: 1 }],
          },
        },
      },
    ],
  },
}));
