import { defineConfig } from "vite";
import { scopedName } from "../design/scripts/cssNames.ts";

// What Storybook adds to its own Vite config: the CSS Module names of the webview build.
export default defineConfig({
  css: { modules: { generateScopedName: scopedName } },
});
