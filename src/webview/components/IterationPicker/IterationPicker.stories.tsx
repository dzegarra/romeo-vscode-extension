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

function Live(args: React.ComponentProps<typeof IterationPicker>) {
  const [items, setItems] = useState(args.iterations);
  return (
    <IterationPicker
      {...args}
      iterations={items}
      onChoose={(ids) => setItems(items.map((i) => ({ ...i, chosen: ids.includes(i.id) })))}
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

export const NoneChosen: Story = {
  args: {
    iterations: BY_TEAM.map((i) => ({ ...i, chosen: false })),
    open: true,
    today: "2026-11-28",
    onShowEarlier: () => {},
  },
  render: (a) => <Live {...a} />,
};
