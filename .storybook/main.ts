import type { StorybookConfig } from "@storybook/react-vite";
import type { Rolldown } from "vite";

// Storybook: the open catalogue of the webview components, one `<Name>.stories.tsx` next to each.
// The stories are also the previews of the Boards UI design system (design/storyPreview.tsx), so
// every state of a component is drawn in one place. Built with its own small Vite config: the
// project's vite.config.mts builds the extension (SSR, CommonJS) and would not suit a static site.
const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  // Components, then whole screens of the pages (the place a page is reviewed).
  stories: [
    "../src/webview/components/**/*.stories.tsx",
    "../src/webview/myWork/*.stories.tsx",
    "../src/webview/details/*.stories.tsx",
    "../src/webview/timeline/*.stories.tsx",
    "../src/webview/structure/*.stories.tsx",
    "../src/webview/planner/*.stories.tsx",
    "../src/webview/glossary/*.stories.tsx",
  ],
  addons: ["@storybook/addon-docs", "@storybook/addon-vitest"],
  core: {
    disableTelemetry: true,
    builder: {
      name: "@storybook/builder-vite",
      options: { viteConfigPath: ".storybook/vite.config.mts" },
    },
  },
  viteFinal(config) {
    const build = (config.build ??= {});
    const options = (build.rolldownOptions ??= {});
    const onwarn = options.onwarn;
    // lucide-react marks its modules "use client": meaningless outside a server framework.
    options.onwarn = (warning: Rolldown.RolldownLog, warn: (w: Rolldown.RolldownLog) => void) => {
      if (warning.code === "MODULE_LEVEL_DIRECTIVE") return;
      if (onwarn) onwarn(warning, warn);
      else warn(warning);
    };
    // One static site, read from a local server or Pages: Storybook's own chunks are large.
    build.chunkSizeWarningLimit = 2000;
    return config;
  },
  storySorts: [
    {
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
  ],
};

export default config;
