import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { App } from "./App.tsx";
import type { GlossaryHostMessage } from "../glossaryProtocol.ts";

// Screens: the real Glossary page (App) fed the host's messages. What is drawn here is what ships.

function installApi(open: string[]): void {
  const g = globalThis as { acquireVsCodeApi?: () => unknown; __vscodeApi?: unknown };
  g.acquireVsCodeApi = () => ({
    postMessage: () => undefined,
    getState: () => ({ open }),
    setState: <T,>(s: T): T => s,
  });
  delete g.__vscodeApi;
}

/** `open`: the work item type blocks unfolded at the start (the page's saved fold state). */
function Screen({
  messages,
  query,
  open = [],
}: {
  messages: GlossaryHostMessage[];
  query?: string;
  open?: string[];
}) {
  useState(() => installApi(open));
  useEffect(() => {
    for (const data of messages) window.dispatchEvent(new MessageEvent("message", { data }));
  }, [messages]);
  return (
    <div className="gl-story-frame">
      <App {...(query !== undefined ? { initialQuery: query } : {})} />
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
    seq: 0,
    model: {
      project: "My Agile Project",
      types: { state: "loading" },
      fields: {},
      tags: { state: "loading" },
      teams: { state: "loading" },
    },
  },
];

export const Loading: Story = { args: { messages: LOADING } };

export const NoProject: Story = {
  args: { messages: [{ type: "connection", signedIn: true }] },
};

const TYPES_FULL = [
  {
    name: "Bug",
    referenceName: "Microsoft.VSTS.WorkItemTypes.Bug",
    color: "#cc293d",
    icon: "icon_insect",
    hidden: false,
    disabled: false,
    states: [
      { name: "New", category: "Proposed" as const, color: "#b2b2b2" },
      { name: "Approved", category: "Proposed" as const, color: "#b2b2b2" },
      { name: "Active", category: "InProgress" as const, color: "#007acc" },
      {
        name: "Ready",
        category: "Completed" as const,
        color: "#339933",
        categoryOverridden: true as const,
      },
      { name: "Closed", category: "Completed" as const, color: "#339933" },
    ],
  },
  {
    name: "Task",
    referenceName: "Microsoft.VSTS.WorkItemTypes.Task",
    color: "#f2cb1d",
    icon: "icon_clipboard",
    hidden: false,
    disabled: false,
    states: [
      { name: "New", category: "Proposed" as const, color: "#b2b2b2" },
      { name: "Closed", category: "Completed" as const, color: "#339933" },
    ],
  },
  {
    name: "Test Case",
    referenceName: "Microsoft.VSTS.WorkItemTypes.TestCase",
    color: "#004b50",
    icon: "icon_test_case",
    hidden: true,
    disabled: false,
    states: [{ name: "Design", category: "Proposed" as const, color: "#b2b2b2" }],
  },
];
const FIELDS = {
  state: "ready" as const,
  items: [
    { label: "ID", referenceName: "System.Id", kind: "integer", picklist: false, required: false },
    {
      label: "Title",
      referenceName: "System.Title",
      kind: "string",
      picklist: false,
      required: true,
    },
    {
      label: "Repro Steps",
      referenceName: "Microsoft.VSTS.TCM.ReproSteps",
      kind: "html",
      picklist: false,
      required: false,
    },
  ],
};
const READY = {
  project: "My Agile Project",
  types: { state: "ready" as const, items: TYPES_FULL },
  tags: { state: "ready" as const, items: ["repro", "high-priority", "ux", "needs-review"] },
  teams: { state: "ready" as const, items: ["Mobile Apps", "Checkout Team", "Past Team"] },
};
const CONNECTED: GlossaryHostMessage = {
  type: "connection",
  signedIn: true,
  project: "My Agile Project",
};

export const Loaded: Story = {
  tags: ["readme"],
  parameters: {
    readme: {
      alt: "The glossary with the work item types, states and fields of the project, ready to copy",
    },
  },
  args: {
    open: ["Bug"],
    messages: [
      CONNECTED,
      {
        type: "model",
        seq: 0,
        model: { ...READY, process: { name: "Agile" }, fields: { Bug: FIELDS } },
      },
      { type: "copied", text: "InProgress" },
    ],
  },
};

export const InheritedProcess: Story = {
  args: {
    messages: [
      CONNECTED,
      {
        type: "model",
        seq: 0,
        model: { ...READY, process: { name: "Agile Custom", parent: "Agile" }, fields: {} },
      },
    ],
  },
};

export const BlockLoading: Story = {
  args: {
    open: ["Bug"],
    messages: [
      CONNECTED,
      {
        type: "model",
        seq: 0,
        model: { ...READY, fields: { Bug: { state: "loading" } } },
      },
    ],
  },
};

export const FieldsError: Story = {
  args: {
    open: ["Bug"],
    messages: [
      CONNECTED,
      { type: "model", seq: 0, model: { ...READY, fields: { Bug: { state: "error" } } } },
    ],
  },
};

export const SearchNoMatch: Story = {
  args: {
    query: "zzzz",
    messages: [
      CONNECTED,
      {
        type: "model",
        seq: 0,
        model: { ...READY, fields: { Bug: FIELDS, Task: FIELDS, "Test Case": FIELDS } },
      },
    ],
  },
};

export const BacklogLevels: Story = {
  args: {
    open: ["Bug"],
    messages: [
      CONNECTED,
      {
        type: "model",
        seq: 0,
        model: {
          ...READY,
          process: { name: "Agile Custom", parent: "Agile" },
          groups: [
            { name: "Tasks", types: ["Task"], bugs: [] },
            { name: "Other work item types", types: ["Bug", "Test Case"], bugs: ["Bug"] },
          ],
          fields: {},
        },
      },
    ],
  },
};

export const SearchRepro: Story = {
  args: {
    query: "repro",
    messages: [
      CONNECTED,
      { type: "model", seq: 0, model: { ...READY, fields: { Bug: FIELDS, Task: FIELDS } } },
    ],
  },
};
