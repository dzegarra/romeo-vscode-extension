import { BASE } from "../../../design/tokens.ts";
import { skipMotion } from "../motion.tsx";

// The page as VS Code runs it, for the browser tests (004 T016): VS Code's theme variables on
// <html> and its theme class on <body>, and a stand-in of the webview API that behaves like the
// real one (setState returns the state) and records what the page posts.

export interface Harness {
  posted: unknown[];
  saved: () => unknown;
  /** A message from the host to the page. */
  send(message: unknown): void;
  /** Forgets the acquired API, as a reload of the webview does (the saved state stays). */
  reload(): void;
}

export function installHarness(theme: "dark" | "light" = "dark", savedState?: unknown): Harness {
  skipMotion();
  const html = document.documentElement;
  for (const b of BASE) {
    const value = b.values[theme];
    if (value) html.style.setProperty(b.variable, value);
  }
  document.body.className = `vscode-${theme}`;
  const posted: unknown[] = [];
  let saved = savedState;
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: (m: unknown) => posted.push(m),
    getState: () => saved,
    setState: <T>(s: T): T => ((saved = s), s),
  });
  delete g.__vscodeApi;
  return {
    posted,
    saved: () => saved,
    send: (message) => window.dispatchEvent(new MessageEvent("message", { data: message })),
    reload: () => delete g.__vscodeApi,
  };
}
