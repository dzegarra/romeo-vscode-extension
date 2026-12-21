// Frames the stories put a component in, as the sidebar does (stories only: not exported from
// index.ts). Storybook decorators: `decorators: [inTree]`.

import type { ReactNode } from "react";
import { SidebarView } from "./SidebarView/SidebarView.tsx";
import { SprintTree } from "./SprintTree/SprintTree.tsx";

type Story = () => ReactNode;

/** Inside the sidebar's tree (SidebarView > SprintTree). */
export const inTree = (Story: Story) => (
  <SidebarView>
    <SprintTree>
      <Story />
    </SprintTree>
  </SidebarView>
);

/** A list of cards, as a status section draws them. */
export const inList = (Story: Story) => (
  <ul
    style={{
      listStyle: "none",
      margin: 0,
      padding: 0,
      display: "flex",
      flexDirection: "column",
      gap: "var(--space-2)",
    }}
  >
    <Story />
  </ul>
);

/** A fixed width, as in a sidebar of that size. */
export const width = (px: number) => (Story: Story) => (
  <div style={{ width: px }}>
    <Story />
  </div>
);

/** The surface of a PopoverPanel (view options or legend), for the content components that sit in one. */
export const onPopover = (size: "options" | "legend") => (Story: Story) => (
  <div
    style={{
      width: `min(var(--${size === "legend" ? "sheet" : "overlay"}), 100%)`,
      boxSizing: "border-box",
      borderRadius: "var(--radius-lg)",
      background: "var(--popover)",
      boxShadow: "var(--overlay-shadow)",
    }}
  >
    <Story />
  </div>
);

/** The width of the viewport the board gives the story (260, 300, 340…), as a sidebar of that size. */
export const fluid = (Story: Story) => (
  <div style={{ width: "100%" }}>
    <Story />
  </div>
);

/** Room above a story for a popover that opens upward; goes inside `inList` (stories only). */
export const withRoomAbove = (px: number) => (Story: Story) => (
  <li role="presentation" style={{ listStyle: "none", paddingTop: px }}>
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      <Story />
    </ul>
  </li>
);

/** A component's README for its Storybook docs page, without its title (the page has one). */
export const componentDocs = (readme: string): string => readme.replace(/^# .*\n+/, "");
