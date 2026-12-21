import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { IterationChoice } from "../../../core/timeline/types.ts";
import { IterationPicker } from "./IterationPicker.tsx";

const meta = {
  title: "Controls/IterationPicker",
  component: IterationPicker,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 420, width: 440 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof IterationPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

const it = (
  id: string,
  name: string,
  team: string,
  start: string | undefined,
  finish: string | undefined,
  current = false,
  chosen = false,
): IterationChoice => ({ id, name, team, start, finish, current, chosen });

const BY_TEAM: IterationChoice[] = [
  it("a6", "Sprint 6", "Web team", "2026-11-02", "2026-11-13"),
  it("a7", "Sprint 7", "Web team", "2026-11-16", "2026-11-27", true, true),
  it("a8", "Sprint 8", "Web team", "2026-11-30", "2026-12-11"),
  it("b11", "Sprint 11", "API team", "2026-11-09", "2026-11-20"),
  it("b12", "Sprint 12", "API team", "2026-11-23", "2026-12-04", true, true),
  it("b13", "Sprint 13", "API team", "2026-12-07", "2026-12-18"),
];

/** `teams` teams of `per` sprints each, two weeks apart; the first `ticked` are chosen. */
function many(teams: number, per: number, ticked: number): IterationChoice[] {
  const out: IterationChoice[] = [];
  for (let t = 1; t <= teams; t++)
    for (let k = 1; k <= per; k++) {
      const start = new Date(Date.UTC(2026, 5, 29 + (k - 1) * 14));
      const finish = new Date(start.getTime() + 11 * 864e5);
      out.push(
        it(
          `t${String(t)}-${String(k)}`,
          `Sprint ${String(k)}`,
          `Team ${String(t)}`,
          start.toISOString().slice(0, 10),
          finish.toISOString().slice(0, 10),
          false,
          out.length < ticked,
        ),
      );
    }
  return out;
}

/** The window of the stories: 300 px wide, the panel keeps inside it. */
const Window = (Story: React.ComponentType) => (
  <div style={{ position: "relative", width: 300, height: "100vh", overflow: "hidden" }}>
    <Story />
  </div>
);

function Live(args: React.ComponentProps<typeof IterationPicker>) {
  const [items, setItems] = useState(args.iterations);
  return (
    <IterationPicker
      {...args}
      iterations={items}
      onChoose={(ids) => {
        setItems(items.map((i) => ({ ...i, chosen: ids.includes(i.id) })));
        args.onChoose?.(ids);
      }}
    />
  );
}

export const ByTeam: Story = {
  args: {
    iterations: BY_TEAM,
    open: true,
    today: "2026-11-28",
    onShowEarlier: () => {},
  },
  render: (a) => <Live {...a} />,
};

export const SeveralTicked: Story = {
  args: {
    iterations: BY_TEAM.map((i) => ({ ...i, chosen: i.id !== "b13" })),
    open: true,
    today: "2026-11-28",
  },
  render: (a) => <Live {...a} />,
};

export const NoDates: Story = {
  args: {
    iterations: [
      it("n1", "Backlog", "Web team", undefined, undefined, false, true),
      it("n2", "Sprint 7", "Web team", "2026-11-16", "2026-11-27", true),
      it("n3", "Sprint 8", "Web team", "2026-11-30", "2026-12-11"),
    ],
    open: true,
    today: "2026-11-28",
  },
  render: (a) => <Live {...a} />,
};

export const Closed: Story = {
  args: { iterations: BY_TEAM, open: false, today: "2026-11-28" },
};

/** `compact`: a 24 px button. */
export const Compact: Story = {
  args: { iterations: BY_TEAM, open: false, compact: true, today: "2026-11-28" },
};

export const NoneChosen: Story = {
  args: {
    iterations: BY_TEAM.map((i) => ({ ...i, chosen: false })),
    open: true,
    today: "2026-11-28",
    onShowEarlier: () => {},
  },
  render: (a) => <Live {...a} />,
};

const small = { decorators: [Window], parameters: { boardsUI: { layout: "row", padding: 0 } } };

/** 120 iterations (6 teams): the panel stops at the window, the list scrolls inside. */
export const Many120: Story = {
  ...small,
  args: { iterations: many(6, 20, 2), open: true, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
};

/** 22 ticked: they come first, under Chosen, each with its team. */
export const Ticked22: Story = {
  ...small,
  args: { iterations: many(2, 60, 22), open: true, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
};

/** Filtered "sprint 17": groups without a match go, the matches are marked. */
export const Filtered: Story = {
  ...small,
  args: { iterations: many(6, 20, 2), open: true, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector("input[type=search]") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "sprint 17",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  },
};

/** Nothing matches: a way out, the footer stays (SC-003). */
export const EmptyFilter: Story = {
  ...small,
  args: { iterations: many(6, 20, 2), open: true, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector("input[type=search]") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "sprint 400",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  },
};

/** One chosen: the button shows its name. */
export const OneChosen: Story = {
  ...small,
  args: { iterations: many(6, 20, 1), open: false, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
};

const clickBox = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll("label")]
    .find((l) => l.textContent?.startsWith(name))
    ?.querySelector("input")
    ?.click();

/** Two ticks not applied yet: the footer counts them, the button still shows the applied set. */
export const Draft: Story = {
  ...small,
  args: { iterations: many(6, 20, 2), open: true, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
  play: async ({ canvasElement }) => {
    clickBox(canvasElement, "Sprint 5 \u00b7 Team 1");
    clickBox(canvasElement, "Sprint 6");
  },
};

/** After Apply: the panel is closed and the button counts the new set. */
export const Applied: Story = {
  ...small,
  args: { iterations: many(6, 20, 4), open: false, today: "2026-11-20" },
  render: (a) => <Live {...a} />,
};
