import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { DETAILS, NEXT_STEPS, detailsStatus } from "../../../design/data.ts";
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
  const g = globalThis as {
    acquireVsCodeApi?: () => unknown;
    __vscodeApi?: unknown;
  };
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
    <div
      style={{
        width,
        maxWidth: "100%",
        border: "1px solid var(--hairline)",
        borderRadius: 4,
      }}
    >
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
export const Custom1100: Story = {
  args: { model: DETAILS.custom, width: 1100 },
};
export const Custom640: Story = { args: { model: DETAILS.custom, width: 640 } };

export const Scrum1100ActivityLoading: Story = {
  args: {
    model: {
      ...DETAILS.scrum,
      activity: { state: "loading", events: [], kinds: [], spansYears: false },
    },
    width: 1100,
  },
};
export const Scrum1100NoTasks: Story = {
  args: {
    model: {
      ...DETAILS.scrum,
      children: { ...DETAILS.scrum.children, rows: [] },
    },
    width: 1100,
  },
};

export const Unreadable640: Story = {
  args: { model: detailsStatus("unreadable"), width: 640 },
};
export const SignedOut640: Story = {
  args: { model: detailsStatus("signedOut"), width: 640 },
};
export const Scrum1100MoreFields: Story = {
  args: { model: DETAILS.scrum, width: 1100, ui: { moreFields: true } },
};
export const Loading1100: Story = {
  args: { model: detailsStatus("loading"), width: 1100 },
};
export const Loading640: Story = {
  args: { model: detailsStatus("loading"), width: 640 },
};

export const CreateBranch1100: Story = {
  args: { model: NEXT_STEPS.createBranch, width: 1100 },
};
export const CreateBranch640: Story = {
  args: { model: NEXT_STEPS.createBranch, width: 640 },
};
export const Checkout1100: Story = {
  args: { model: NEXT_STEPS.checkout, width: 1100 },
};
export const Checkout640: Story = {
  args: { model: NEXT_STEPS.checkout, width: 640 },
};
export const CreatePullRequest1100: Story = {
  args: { model: NEXT_STEPS.createPullRequest, width: 1100 },
};
export const CreatePullRequest640: Story = {
  args: { model: NEXT_STEPS.createPullRequest, width: 640 },
};
/** Below 560 px the header keeps only the highlighted button; Checkout and the rest are in ⋯. */
export const CreatePullRequest500: Story = {
  args: { model: NEXT_STEPS.createPullRequest, width: 500 },
};
export const Checkout500: Story = {
  args: { model: NEXT_STEPS.checkout, width: 500 },
};
export const DraftPullRequest1100: Story = {
  args: { model: NEXT_STEPS.draftPullRequest, width: 1100 },
};
export const DraftPullRequest640: Story = {
  args: { model: NEXT_STEPS.draftPullRequest, width: 640 },
};
export const PublishedPullRequest1100: Story = {
  args: { model: NEXT_STEPS.publishedPullRequest, width: 1100 },
};
export const PublishedPullRequest640: Story = {
  args: { model: NEXT_STEPS.publishedPullRequest, width: 640 },
};
export const NotListed1100: Story = {
  args: { model: NEXT_STEPS.notListed, width: 1100 },
};
/** At a narrow panel the page reflows: nothing scrolls sideways. */
export const Scrum300: Story = {
  args: { model: DETAILS.scrum, width: 300 },
  play: async ({ canvasElement }) => {
    await new Promise((r) => setTimeout(r, 100));
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) throw new Error("horizontal scroll at 300 px");
    // One track at a time: the compact one, the wide one is display:none.
    const shown = [...canvasElement.querySelectorAll<HTMLElement>('[aria-label="Track"]')].filter(
      (t) => t.offsetParent !== null,
    );
    if (shown.length !== 1) throw new Error(`${shown.length} tracks shown at 300 px`);
    const bar = canvasElement.querySelector<HTMLElement>('[aria-label="Actions"]');
    if (bar && bar.scrollWidth > bar.clientWidth) throw new Error("action bar overflows at 300 px");
  },
};
export const NotListed640: Story = {
  args: { model: NEXT_STEPS.notListed, width: 640 },
};
