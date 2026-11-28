import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { App } from "./App.tsx";
import {
  AUTO_EXPANDED,
  EMPTY,
  EXPANDED,
  LOADING,
  NO_DATES,
  READY,
} from "./fixtures.ts";
import type { TimelineModel } from "../timelineProtocol.ts";

// Screens: the real timeline page (App) fed a model, at a wide width so the NOW line and the
// hatched days show. What is drawn here is what ships. Use the theme switch for dark and light.

interface ScreenProps {
  model: TimelineModel;
  width: number;
  /** Local density is the page's; the story clicks nothing, so compact is a second model-less story. */
  compact?: boolean;
  /** Scroll the track sideways by this many px: the label column stays pinned. */
  scrollX?: number;
  /** The height of the panel; short enough, the track also scrolls vertically. */
  height?: number;
  /** The stored width of the label column (default 300). */
  labelWidth?: number;
}

function installApi(): void {
  const g = globalThis as {
    acquireVsCodeApi?: () => unknown;
    __vscodeApi?: unknown;
  };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => undefined,
    setState: <T,>(s: T): T => s,
  });
  delete g.__vscodeApi;
}

function Screen({
  model,
  width,
  compact,
  scrollX,
  height = 560,
  labelWidth,
}: ScreenProps) {
  useState(installApi);
  useEffect(() => {
    window.dispatchEvent(
      new MessageEvent("message", { data: { type: "model", model } }),
    );
  }, [model]);
  useEffect(() => {
    if (!compact) return;
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Compact cards"]')
      ?.click();
  }, [compact, model]);
  useEffect(() => {
    if (!scrollX) return;
    const id = setTimeout(() => {
      const el = document.querySelector<HTMLElement>(".tl-scroll");
      if (el) el.scrollLeft = scrollX;
    }, 50);
    return () => clearTimeout(id);
  }, [scrollX, model]);
  return (
    <div
      style={{
        width,
        maxWidth: "100%",
        height,
        display: "block",
        overflow: "hidden",
        border: "1px solid var(--hairline)",
        borderRadius: 4,
      }}
    >
      <App {...(labelWidth ? { initialLabelWidth: labelWidth } : {})} />
    </div>
  );
}

const meta = {
  title: "Screens/Timeline",
  component: Screen,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FirstLoad: Story = { args: { model: LOADING, width: 1100 } };
export const Empty: Story = { args: { model: EMPTY, width: 1100 } };
export const NoDates: Story = { args: { model: NO_DATES, width: 1100 } };
export const Normal: Story = { args: { model: READY, width: 1100 } };
export const Compact: Story = {
  args: { model: READY, width: 1100, compact: true },
};
export const Collapsed: Story = { args: { model: READY, width: 1100 } };
export const Expanded: Story = { args: { model: EXPANDED, width: 1100 } };
export const AutoExpandedNeedsYou: Story = {
  args: { model: AUTO_EXPANDED, width: 1100 },
};

/** The track scrolled sideways: the label column (rows and section labels) stays pinned over the frosted strip, with child rows
 * open and a panel short enough to scroll vertically (the horizontal scrollbar sits at the bottom). */
export const ScrolledSideways: Story = {
  args: { model: EXPANDED, width: 700, scrollX: 260, height: 360 },
};

/** The label column resized (stored width 420 px); drag the right edge of the column or focus it and use the arrows. */
export const WideLabelColumn: Story = {
  args: { model: EXPANDED, width: 1100, labelWidth: 420 },
};
export const WideLabelColumnLoading: Story = {
  args: { model: LOADING, width: 1100, labelWidth: 420 },
};
