import "../src/webview/fonts.ts";
import "../src/webview/tailwind.css";
import { useEffect } from "react";
import type { Preview } from "@storybook/react-vite";
import { Theme, type ThemeProps } from "../design/bundle/Theme.tsx";
import { themeCss } from "../design/tokens.ts";
import { MotionRoot } from "../src/webview/motion.tsx";

// Every story inside one of VS Code's default themes (the toolbar switch), with the token values
// of design/tokens.ts: the same values the Boards UI design system shows.
const style = document.createElement("style");
style.textContent = themeCss();
document.head.append(style);

const THEMES: { value: NonNullable<ThemeProps["theme"]>; title: string }[] = [
  { value: "dark", title: "Dark" },
  { value: "light", title: "Light" },
  { value: "hc-dark", title: "High contrast dark" },
  { value: "hc-light", title: "High contrast light" },
];

/** The page behind the story takes the theme's page colour: a story whose height is not a whole pixel
 * would otherwise show a 1 px white line under its frame when the root is screenshotted. */
function PageColour({ theme }: { theme: string }) {
  useEffect(() => {
    const cls = `bu-theme-${theme}`;
    document.body.classList.add(cls);
    document.body.style.background = "var(--bg)";
    return () => document.body.classList.remove(cls);
  }, [theme]);
  return null;
}

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "VS Code theme",
      toolbar: { icon: "contrast", items: THEMES, dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "dark" },
  // A docs page per component (its README and every story), groups in the Boards UI order.
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    backgrounds: { disable: true },
  },
  decorators: [
    (Story, { globals }) => (
      <MotionRoot>
        <Theme theme={(globals["theme"] as ThemeProps["theme"]) ?? "dark"}>
          <PageColour theme={(globals["theme"] as string | undefined) ?? "dark"} />
          <div style={{ padding: 16, boxSizing: "border-box" }}>
            <Story />
          </div>
        </Theme>
      </MotionRoot>
    ),
  ],
};

export default preview;
