import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { App } from "./App.tsx";
import type { StructureHostMessage } from "../structureProtocol.ts";
import type { StructureModel } from "../../core/structure/model.ts";
import { AREAS_NO_OWNERSHIP, MODEL, TEAMS } from "./fixtures.ts";

// Screens: the real structure page (App) fed the host's messages. What is drawn here is what ships.

function installApi(): void {
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => undefined,
    setState: <T,>(s: T): T => s,
  });
  delete g.__vscodeApi;
}

function Screen({
  messages,
  tab,
  showPast,
  onlyHints,
}: {
  messages: StructureHostMessage[];
  tab?: "iterations" | "areas";
  showPast?: boolean;
  onlyHints?: boolean;
}) {
  useState(installApi);
  useEffect(() => {
    for (const data of messages) window.dispatchEvent(new MessageEvent("message", { data }));
  }, [messages]);
  return (
    <div className="st-story-frame">
      <App
        {...(tab ? { initialTab: tab } : {})}
        {...(showPast !== undefined ? { initialShowPast: showPast } : {})}
        {...(onlyHints !== undefined ? { initialOnlyHints: onlyHints } : {})}
      />
    </div>
  );
}

const meta = {
  title: "Screens/Structure",
  component: Screen,
  parameters: { layout: "padded" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

const CONN: StructureHostMessage = { type: "connection", signedIn: true, project: "My Project" };
const model = (m: StructureModel, seq = 0): StructureHostMessage => ({
  type: "model",
  seq,
  model: m,
});
const READY: StructureHostMessage[] = [CONN, { type: "settings", teamColours: true }, model(MODEL)];

export const Ready: Story = { args: { messages: READY } };
export const ShowPastOn: Story = { args: { messages: READY, showPast: true } };
export const TeamColoursOff: Story = {
  args: { messages: [CONN, { type: "settings", teamColours: false }, model(MODEL)] },
};
export const AreasTab: Story = { args: { messages: READY, tab: "areas" } };
export const AreasTeamColoursOff: Story = {
  args: {
    messages: [CONN, { type: "settings", teamColours: false }, model(MODEL)],
    tab: "areas",
  },
};
export const OnlyHintsIterations: Story = { args: { messages: READY, onlyHints: true } };
export const OnlyHintsAreas: Story = { args: { messages: READY, tab: "areas", onlyHints: true } };
export const AreasTeamFieldNotArea: Story = {
  args: {
    messages: [
      CONN,
      model({
        ...MODEL,
        areas: { state: "ready", rows: AREAS_NO_OWNERSHIP, teamFieldIsArea: false },
      }),
    ],
    tab: "areas",
  },
};
export const Loading: Story = {
  args: {
    messages: [
      CONN,
      model({
        ...MODEL,
        iterations: { state: "loading", rows: [], unknownSprints: {} },
        areas: { state: "loading", rows: [], teamFieldIsArea: true },
      }),
    ],
  },
};
export const NoProject: Story = {
  args: { messages: [{ type: "connection", signedIn: true }] },
};
export const NoTeams: Story = {
  args: { messages: [CONN, model({ ...MODEL, teams: [] })] },
};
export const Refreshing: Story = {
  args: { messages: [...READY, { type: "refreshing", on: true }] },
};
export const OneTeamUnreadable: Story = {
  args: {
    messages: [
      CONN,
      model({
        ...MODEL,
        teams: TEAMS.map((t) =>
          t.id === "t2" ? { ...t, status: "unreadable", reason: "Azure DevOps answered 403" } : t,
        ),
      }),
    ],
    showPast: true,
  },
};
