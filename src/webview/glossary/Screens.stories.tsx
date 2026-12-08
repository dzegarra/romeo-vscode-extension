import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import "./page.css";
import { App } from "./App.tsx";
import type { BoardColumn, GlossaryHostMessage } from "../glossaryProtocol.ts";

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

function Screen({ messages, query }: { messages: GlossaryHostMessage[]; query?: string }) {
  useState(installApi);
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
      boards: { state: "loading" },
      tags: { state: "loading" },
      teams: { state: "loading" },
    },
  },
];

export const Loading: Story = { args: { messages: LOADING } };

export const NoProject: Story = {
  args: { messages: [{ type: "connection", signedIn: true }] },
};

const TYPES = ["Bug", "Task", "Epic"].map((name) => ({
  name,
  hidden: false,
  disabled: false,
  states: [],
}));
const FIELDS = {
  state: "ready" as const,
  items: [
    {
      label: "ID",
      referenceName: "System.Id",
      kind: "integer",
      picklist: false,
      required: false,
      group: "Header",
    },
    {
      label: "Title",
      referenceName: "System.Title",
      kind: "string",
      picklist: false,
      required: true,
      group: "Header",
    },
    {
      label: "Priority",
      referenceName: "Microsoft.VSTS.Common.Priority",
      kind: "integer",
      picklist: true,
      required: false,
      group: "Planning",
    },
    {
      label: "Tags",
      referenceName: "System.Tags",
      kind: "plainText",
      picklist: false,
      required: false,
    },
  ],
};
const READY = {
  project: "My Agile Project",
  chosen: "Bug",
  types: { state: "ready" as const, items: TYPES },
  boards: { state: "loading" as const },
  tags: { state: "loading" as const },
  teams: { state: "loading" as const },
};

export const FieldsLoaded: Story = {
  args: {
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      { type: "model", seq: 0, model: { ...READY, fields: { Bug: FIELDS } } },
      { type: "copied", text: "System.Title" },
    ],
  },
};

export const FieldsError: Story = {
  args: {
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      { type: "model", seq: 0, model: { ...READY, fields: { Bug: { state: "error" } } } },
    ],
  },
};

const TYPES_FULL = [
  {
    name: "Bug",
    referenceName: "Microsoft.VSTS.WorkItemTypes.Bug",
    color: "#cc293d",
    icon: "icon_insect",
    level: "Bugs",
    hidden: false,
    disabled: false,
    states: [
      { name: "New", category: "Proposed" as const, color: "#b2b2b2" },
      { name: "Active", category: "InProgress" as const, color: "#007acc" },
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
const COLUMNS: BoardColumn[] = [
  { name: "New", kind: "incoming", split: false, states: { Bug: "New" } },
  {
    name: "Code review",
    kind: "inProgress",
    split: true,
    states: { Bug: "Active", Task: "Active" },
  },
  { name: "Done", kind: "outgoing", split: false, states: { Bug: "Closed" } },
];
const BOARDS_MODEL = {
  ...READY,
  types: { state: "ready" as const, items: TYPES_FULL },
  fields: { Bug: FIELDS },
};

export const TypesAndBoards: Story = {
  args: {
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      {
        type: "model",
        seq: 0,
        model: {
          ...BOARDS_MODEL,
          boards: {
            state: "ready",
            items: [
              { team: "Alpha", board: "Stories", columns: COLUMNS },
              { team: "Alpha", board: "Epics", columns: COLUMNS.slice(0, 2) },
              { team: "Beta", board: "Stories", columns: COLUMNS },
            ],
          },
        },
      },
    ],
  },
};

export const BoardsTeamInError: Story = {
  args: {
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      {
        type: "model",
        seq: 0,
        model: {
          ...BOARDS_MODEL,
          boards: {
            state: "ready",
            items: [
              { team: "Alpha", board: "Stories", columns: COLUMNS },
              { team: "Beta", board: "", error: true },
            ],
          },
        },
      },
    ],
  },
};

export const BoardsNoTeams: Story = {
  args: {
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      { type: "model", seq: 0, model: { ...BOARDS_MODEL, boards: { state: "noTeams" } } },
    ],
  },
};

const SEARCH_MODEL = {
  ...BOARDS_MODEL,
  fields: {
    Bug: FIELDS,
    Task: { state: "ready" as const, items: FIELDS.items.slice(0, 2) },
    Epic: { state: "loading" as const },
  },
  boards: {
    state: "ready" as const,
    items: [{ team: "Alpha", board: "Stories", columns: COLUMNS }],
  },
};

export const SearchNoMatch: Story = {
  args: {
    query: "zzzz",
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      { type: "model", seq: 0, model: { ...SEARCH_MODEL, fields: { Bug: FIELDS, Task: FIELDS } } },
    ],
  },
};

export const SearchMatchingAColumn: Story = {
  args: {
    query: "code review",
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      { type: "model", seq: 0, model: SEARCH_MODEL },
    ],
  },
};

export const TagsAndUnfoldedPicklist: Story = {
  args: {
    query: "high",
    messages: [
      { type: "connection", signedIn: true, project: "My Agile Project" },
      {
        type: "model",
        seq: 0,
        model: {
          ...BOARDS_MODEL,
          fields: {
            Bug: {
              state: "ready",
              items: [
                ...FIELDS.items.slice(0, 2),
                {
                  label: "Severity",
                  referenceName: "Microsoft.VSTS.Common.Severity",
                  kind: "string",
                  picklist: true,
                  required: false,
                  values: ["1 - Critical", "2 - High", "3 - Medium", "4 - Low"],
                },
                {
                  label: "Area",
                  referenceName: "Custom.Area",
                  kind: "string",
                  picklist: true,
                  required: false,
                },
              ],
            },
            Task: { state: "loading" },
            Epic: { state: "loading" },
          },
          boards: { state: "noTeams" },
          tags: { state: "ready", items: ["repro", "high-priority", "ux", "needs-review"] },
          teams: { state: "ready", items: ["Mobile Apps", "Checkout Team"] },
        },
      },
    ],
  },
};
