import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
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
    options: {
      storySort: {
        order: [
          "Screens",
          "Primitives",
          "Layout",
          "Controls",
          "Rows",
          "Cards",
          "Details",
          "Markers",
          "Feedback",
        ],
      },
    },
  },
  decorators: [
    (Story, { globals }) => (
      <MotionRoot>
        <Theme theme={(globals["theme"] as ThemeProps["theme"]) ?? "dark"}>
          <div style={{ padding: 16, boxSizing: "border-box" }}>
            <Story />
          </div>
        </Theme>
      </MotionRoot>
    ),
  ],
};

export default preview;
