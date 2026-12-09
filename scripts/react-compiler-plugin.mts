import react from "@vitejs/plugin-react";
import type { PluginOption } from "vite";

// React Compiler (memoizes components and hooks) on the webview code only, run natively by Oxc
// (`oxc-transform-react`, no Babel). React 18 has no built-in compiler runtime: the compiled code
// imports `react-compiler-runtime` (a dependency).
export const reactCompiler = (): PluginOption =>
  react({
    include: /[\\/]src[\\/]webview[\\/].*\.tsx?$/,
    compiler: { target: "18" },
  });
