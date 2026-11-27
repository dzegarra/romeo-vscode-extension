import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { DETAILS, detailsStatus } from "../../../design/data.ts";
import type { DetailsViewModel } from "../detailsProtocol.ts";
import { App, type UiState } from "./App.tsx";

// Screens: the real details page (App), fed a view model built from the design data
// (design/data.ts), at the widths of a panel. What is drawn here is what ships. Use the theme
// switch of the toolbar for dark and light.

interface ScreenProps {
  model: DetailsViewModel;
  /** The page's saved UI state. */
  ui?: Partial<UiState>;
  width: number;
}

/** A stand-in for VS Code's webview API holding `ui` as the saved state, before the page mounts. */
function installApi(ui: Partial<UiState>): void {
  let saved: unknown = { scroll: 0, folds: {}, ...ui };
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => saved,
    setState: <T,>(s: T): T => ((saved = s), s),
  });
  delete g.__vscodeApi;
}

function Screen({ model, ui = {}, width }: ScreenProps) {
  // Before App renders: its saved state is read on its first render.
  useState(() => installApi(ui));
  // After App's own effects (children run first): the host posts the model.
  useEffect(() => {
    window.dispatchEvent(new MessageEvent("message", { data: { type: "state", model } }));
  }, [model]);
  return (
    <div style={{ width, border: "1px solid var(--hairline)", borderRadius: 4 }}>
      <App />
    </div>
  );
}

const meta = {
  title: "Screens/Details",
  component: Screen,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Scrum1100: Story = { args: { model: DETAILS.scrum, width: 1100 } };
export const Scrum640: Story = { args: { model: DETAILS.scrum, width: 640 } };
export const Agile1100: Story = { args: { model: DETAILS.agile, width: 1100 } };
export const Agile640: Story = { args: { model: DETAILS.agile, width: 640 } };
export const Custom1100: Story = { args: { model: DETAILS.custom, width: 1100 } };
export const Custom640: Story = { args: { model: DETAILS.custom, width: 640 } };

export const Unreadable640: Story = { args: { model: detailsStatus("unreadable"), width: 640 } };
export const SignedOut640: Story = { args: { model: detailsStatus("signedOut"), width: 640 } };
export const Scrum1100MoreFields: Story = {
  args: { model: DETAILS.scrum, width: 1100, ui: { moreFields: true } },
};
export const Loading1100: Story = { args: { model: detailsStatus("loading"), width: 1100 } };
export const Loading640: Story = { args: { model: detailsStatus("loading"), width: 640 } };
