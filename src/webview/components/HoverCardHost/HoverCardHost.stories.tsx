import { useRef } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { WorkItemHoverCard } from "../Popover/WorkItemHover.tsx";
import { HoverCardHost, type HoverCardHostProps } from "./HoverCardHost.tsx";

const meta = {
  title: "Layout/HoverCardHost",
  component: HoverCardHost,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 600 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HoverCardHost>;
export default meta;
type Story = StoryObj<typeof meta>;

const story = { name: "User Story", color: "#009ccc", icon: "icon_book" };
const active = { name: "Active", category: "InProgress" as const, color: "#007acc" };

/** A board area with one PBI bar; the card shows after the pointer rests on it (or on focus). */
function Board(props: Omit<HoverCardHostProps, "area" | "render"> & { tall?: boolean }) {
  const { tall, ...host } = props;
  const area = useRef<HTMLDivElement>(null);
  return (
    <div ref={area} style={{ minHeight: 260, padding: 24 }}>
      <button
        type="button"
        data-tip="item"
        data-id="24"
        style={{
          width: 180,
          height: 28,
          border: "1px solid var(--hairline-strong)",
          borderRadius: "var(--radius-sm)",
          background: "var(--sunken)",
          color: "var(--fg)",
        }}
      >
        Pay with a saved card
      </button>
      <HoverCardHost
        {...host}
        area={area}
        render={(t) => ({
          label: `Work item ${t.id}`,
          content: (
            <WorkItemHoverCard
              id={t.id}
              type={story}
              state={active}
              title="Pay with a saved card"
              rows={
                tall
                  ? Array.from({ length: 30 }, (_, i) => ({ k: `Row ${i + 1}`, v: "Sprint 4" }))
                  : [{ k: "Sprint", v: "Sprint 4" }]
              }
            />
          ),
        })}
      />
    </div>
  );
}

/** Focuses the bar until its card shows: the host may not listen yet when `play` starts. */
async function focusBar(canvas: HTMLElement) {
  const bar = canvas.querySelector<HTMLElement>("[data-tip]")!;
  await waitFor(() => {
    if (!document.querySelector("[data-hover-popover]")) {
      bar.blur();
      bar.focus();
    }
    return expect(document.querySelector("[data-hover-popover]")).not.toBeNull();
  });
}

/** Keyboard focus on the bar opens the card at once. */
export const OnFocus: Story = {
  args: {} as never,
  render: () => <Board />,
  play: async ({ canvasElement }) => {
    await focusBar(canvasElement);
  },
};

/** Hover cards are off in Options: nothing shows. */
export const Disabled: Story = {
  args: {} as never,
  render: () => <Board enabled={false} />,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>("[data-tip]")?.focus();
  },
};

/** A card taller than the viewport: limited to the room available, its content scrolls inside. */
export const TallCard: Story = {
  args: {} as never,
  render: () => <Board tall />,
  play: async ({ canvasElement }) => {
    await focusBar(canvasElement);
  },
};
