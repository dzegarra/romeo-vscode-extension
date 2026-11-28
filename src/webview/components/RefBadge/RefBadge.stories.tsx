import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import type { Category } from "../types.ts";
import { RefBadge } from "./RefBadge.tsx";

const meta = {
  title: "Markers/RefBadge",
  component: RefBadge,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof RefBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

const CATEGORIES: Category[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
  "Unknown",
];
const SIZES = ["md", "sm"] as const;
const PR_STATES = ["draft", "active", "merged", "abandoned"] as const;
const reason = "Waiting for your review";

export const Neutral: Story = {
  args: {
    kind: "item",
    id: 1042,
    type: T.Pbi,
    stateName: "Committed",
    title: "Sign-in page",
  },
  render: (a) => (
    <>
      {SIZES.map((size) => (
        <RefBadge key={size} {...a} size={size} />
      ))}
    </>
  ),
};

export const EveryCategory: Story = {
  args: { kind: "item", id: 1042, type: T.Pbi },
  render: () => (
    <>
      {SIZES.map((size) =>
        CATEGORIES.map((category) => (
          <RefBadge
            key={size + category}
            kind="item"
            id={1042}
            type={T.Pbi}
            size={size}
            category={category}
            stateName={category}
          />
        )),
      )}
    </>
  ),
};

export const EveryType: Story = {
  args: { kind: "item", id: 1042, type: T.Pbi },
  render: () => (
    <>
      {Object.values(T).map((type, i) => (
        <RefBadge key={type.name} kind="item" id={1000 + i} type={type} category="InProgress" />
      ))}
    </>
  ),
};

export const UnknownIcon: Story = {
  args: { kind: "item", id: 1043, type: T.Pbi },
  render: () => (
    <>
      {SIZES.map((size) => (
        <RefBadge
          key={size}
          kind="item"
          id={1043}
          size={size}
          type={{ name: "Custom", color: "#2b88d8", icon: "icon_unknown" }}
          category="InProgress"
        />
      ))}
    </>
  ),
};

export const PullRequests: Story = {
  args: { kind: "pr", id: 2210, state: "active" },
  render: () => (
    <>
      {SIZES.map((size) =>
        PR_STATES.map((state) => (
          <RefBadge key={size + state} kind="pr" id={2210} state={state} size={size} />
        )),
      )}
    </>
  ),
};

export const NeedsYou: Story = {
  args: { kind: "pr", id: 2211, state: "active", needsYou: reason },
  render: (a) => (
    <>
      {SIZES.map((size) => (
        <RefBadge key={size} {...a} size={size} />
      ))}
    </>
  ),
};

export const Clickable: Story = {
  args: { kind: "item", id: 1042, type: T.Pbi },
  render: () => (
    <>
      {SIZES.map((size) => (
        <RefBadge
          key={size}
          kind="item"
          id={1042}
          type={T.Pbi}
          category="InProgress"
          size={size}
          onClick={() => {}}
        />
      ))}
      <RefBadge kind="pr" id={2210} state="active" onClick={() => {}} />
    </>
  ),
};

/** Every state side by side: Done and merged are solid, the others tinted. */
export const EveryState: Story = {
  args: { kind: "item", id: 1042, type: T.Pbi },
  render: () => (
    <>
      {SIZES.map((size) => (
        <span key={size} style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}>
          {CATEGORIES.map((category) => (
            <RefBadge
              key={category}
              kind="item"
              id={1042}
              type={T.Pbi}
              size={size}
              category={category}
              stateName={category}
            />
          ))}
          {PR_STATES.map((state) => (
            <RefBadge key={state} kind="pr" id={2210} state={state} size={size} />
          ))}
          <RefBadge kind="pr" id={2211} state="active" needsYou={reason} size={size} />
        </span>
      ))}
    </>
  ),
};
