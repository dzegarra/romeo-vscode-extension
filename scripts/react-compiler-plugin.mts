import react from "@vitejs/plugin-react";
import type { PluginOption } from "vite";

// React Compiler (memoizes components and hooks) on the webview code only, run natively by Oxc
// (`oxc-transform-react`, no Babel). React 19 ships the compiler runtime (`react/compiler-runtime`).
export const reactCompiler = (): PluginOption =>
  react({
    include: /[\\/]src[\\/]webview[\\/].*\.tsx?$/,
    compiler: { target: "19" },
  });
