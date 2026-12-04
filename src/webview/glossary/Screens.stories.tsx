import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { App } from "./App.tsx";
import type { GlossaryHostMessage } from "../glossaryProtocol.ts";

// Screens: the real Glossary page (App) fed the host's messages. What is drawn here is what ships.

function installApi(): void {
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => undefined,
    setState: <T,>(s: T): T => s,
  });
  delete g.__vscodeApi;
}

function Screen({ messages }: { messages: GlossaryHostMessage[] }) {
  useState(installApi);
  useEffect(() => {
    for (const data of messages) window.dispatchEvent(new MessageEvent("message", { data }));
  }, [messages]);
  return (
    <div className="gl-story-frame">
      <App />
    </div>
  );
}

const meta = {
  title: "Screens/Glossary",
  component: Screen,
  parameters: { layout: "padded" },
} satisfies Meta<typeof Screen>;
export default meta;
type Story = StoryObj<typeof meta>;

const LOADING: GlossaryHostMessage[] = [
  { type: "connection", signedIn: true, project: "My Agile Project" },
  {
    type: "model",
    model: {
      project: "My Agile Project",
      types: { state: "loading" },
      fields: {},
      boards: { state: "loading" },
      tags: { state: "loading" },
    },
  },
];

export const Loading: Story = { args: { messages: LOADING } };

export const NoProject: Story = {
  args: { messages: [{ type: "connection", signedIn: true }] },
};
