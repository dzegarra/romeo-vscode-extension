/// <reference types="vite/client" />
// The Boards UI preview of each component: its stories (`<Name>.stories.tsx` next to it), laid
// out by design/storyPreview.tsx. The design system mounts `BoardsUI.Previews.<Name>` in the
// component's preview.html; where the preview sits on its page is in previewMeta.ts.

import type { ReactNode } from "react";
import { storyPreview } from "./storyPreview.tsx";

const modules = import.meta.glob<Record<string, unknown>>(
  "../src/webview/components/*/*.stories.tsx",
  { eager: true },
);

// A module's exports come sorted by name; the page keeps the order of the file, as Storybook does.
const sources = import.meta.glob<string>("../src/webview/components/*/*.stories.tsx", {
  eager: true,
  query: "?raw",
  import: "default",
});
const exportOrder = (path: string): string[] =>
  [...(sources[path] ?? "").matchAll(/^export const (\w+)\b/gm)].map((m) => m[1] ?? "");

/** The component a stories module is for: the name of its folder. */
const componentOf = (path: string): string => path.split("/").at(-2) ?? path;

/** Each preview as a component, for `BoardsUI.Previews.<Name>`. */
export const Previews: Record<string, () => ReactNode> = Object.fromEntries(
  Object.entries(modules).map(([path, mod]) => [
    componentOf(path),
    storyPreview(mod, exportOrder(path)),
  ]),
);
