import type { ReactNode } from "react";
import s from "./Theme.module.css";

export interface ThemeProps {
  theme?: "dark" | "light" | "hc-dark" | "hc-light";
  children?: ReactNode;
}

/**
 * Design harness, not a UI component: gives its content the token values of one of VS Code's
 * default themes (the classes come from design/tokens.ts). The webview reads the user's real theme
 * through src/webview/tokens.css instead.
 */
export function Theme({ theme = "dark", children }: ThemeProps) {
  return (
    <div
      className={`bu-theme-${theme} ${s.root}`}
      data-contrast={theme.startsWith("hc") ? "high" : "normal"}
    >
      {children}
    </div>
  );
}
