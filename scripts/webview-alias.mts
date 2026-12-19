import { fileURLToPath } from "node:url";
import type { Alias } from "vite";

// `@/…` is src/webview/…: the alias of baby-ui's source (components.json, tsconfig paths) in every
// build that compiles the webview code (the page bundles, Storybook, the tests).
export const webviewAlias: Alias[] = [
  { find: /^@\//, replacement: fileURLToPath(new URL("../src/webview/", import.meta.url)) },
];
