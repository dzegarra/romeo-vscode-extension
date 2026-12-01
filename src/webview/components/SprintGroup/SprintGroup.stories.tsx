import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { useEffect, useRef, type ReactNode } from "react";
import { expect, fn } from "storybook/test";
import { AGILE, SCRUM } from "../../../../design/data.ts";
import { SearchBox } from "../SearchBox/SearchBox.tsx";
import { SprintTree } from "../SprintTree/SprintTree.tsx";
import { inTree } from "../storyFrames.tsx";
import { ClosedRow } from "../ClosedRow/ClosedRow.tsx";
import { NORMAL, cardProps } from "../WorkItemCard/storyCards.ts";
import { WorkItemCard } from "../WorkItemCard/WorkItemCard.tsx";
import { SprintGroup } from "./SprintGroup.tsx";

const meta = {
  title: "Rows/SprintGroup",
  component: SprintGroup,
  decorators: [inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof SprintGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    title: "Sprint 3",
    badge: "Starts 16 Nov",
    subtitle: "16–27 Nov · My Scrum project Team",
  },
};
export const WithItems: Story = {
  args: {
    title: "B Sprint 1",
    badge: "5 days left",
    badgeTone: "accent",
    subtitle: "9–20 Nov · Team B",
    total: 2,
  },
  render: (args) => (
    <SprintGroup {...args}>
      <WorkItemCard {...cardProps(SCRUM.groups[1]!.cards[0]!)} />
    </SprintGroup>
  ),
};
/** In progress first, then the rest, then the closed fold: no state sections between them. */
export const InProgressFirst: Story = {
  args: {
    title: "Sprint 2",
    badge: "Ended 13 Nov",
    subtitle: "3–13 Nov · My Scrum project Team",
    total: 5,
  },
  render: (args) => {
    const { cards, closed } = SCRUM.groups[0]!;
    return (
      <SprintGroup {...args}>
        {cards.map((c) => (
          <WorkItemCard key={c.id} {...cardProps(c)} />
        ))}
        {closed.length > 0 ? (
          <ClosedRow count={closed.length} expanded={false} onToggle={() => undefined}>
            {closed.map((c) => (
              <WorkItemCard key={c.id} {...cardProps(c)} />
            ))}
          </ClosedRow>
        ) : null}
      </SprintGroup>
    );
  },
};

const ITERATION = {
  title: "Iteration 1",
  badge: "4 days left",
  badgeTone: "accent",
  subtitle: "16–27 Nov · Team A",
  done: 1,
  inProgress: 4,
  total: 8,
} as const;
const SPRINT = { done: 12, inProgress: 14, total: 40 };
const cardsOf = (n: number) => AGILE.groups[0]!.cards.slice(0, n);

/** The bar is on the whole sprint's scale, the count is the sprint's, the tooltip gives both (019 FR-014). */
export const WithSprintCounts: Story = {
  args: { ...ITERATION, sprint: SPRINT },
  render: (args) => (
    <SprintGroup {...args}>
      {cardsOf(2).map((c) => (
        <WorkItemCard key={c.id} {...cardProps(c)} />
      ))}
    </SprintGroup>
  ),
};
/** Counts not read or refused: the user's bar alone. */
export const WithoutSprintCounts: Story = {
  args: { ...ITERATION },
  render: WithSprintCounts.render!,
};
/** The sprint's cards are loading: its header stays, the cards are placeholders. */
export const Loading: Story = {
  args: { ...ITERATION, sprint: SPRINT, loading: true },
  render: (args) => (
    <SprintGroup {...args}>
      {cardsOf(2).map((c) => (
        <WorkItemCard key={c.id} {...cardProps(NORMAL)} skeleton />
      ))}
    </SprintGroup>
  ),
};
/** Every card hidden by filters: the header stays, a dashed line says why, a button opens the panel. */
export const AllHidden: Story = {
  args: { ...ITERATION, sprint: SPRINT, allHidden: true, hiddenByFilters: 5, onShowHidden: fn() },
};
export const AllHiddenCollapsed: Story = {
  args: {
    ...ITERATION,
    sprint: SPRINT,
    allHidden: true,
    hiddenByFilters: 5,
    collapsed: true,
    onShowHidden: fn(),
  },
};

/** A scrolling view with a toolbar on top, as the Work tab: the header sticks under it (019 FR-015). */
function Viewport({ scroll, children }: { scroll: number; children: ReactNode }) {
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view.current) view.current.scrollTop = scroll;
  }, [scroll]);
  return (
    <div
      ref={view}
      style={{
        position: "relative",
        height: 420,
        width: "100%",
        boxSizing: "border-box",
        overflow: "auto",
        background: "var(--bg)",
        border: "1px solid var(--hairline)",
        padding: "0 var(--space-2)",
      }}
    >
      <div
        data-testid="story-toolbar"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 3,
          height: TOOLBAR,
          boxSizing: "border-box",
          padding: "var(--space-2) 0 0",
          background: "var(--bg)",
        }}
      >
        <SearchBox value="" onChange={() => undefined} />
      </div>
      {children}
    </div>
  );
}
const TOOLBAR = 44;
const sticky = (scroll: number, collapsed = false): Story => ({
  args: { title: "Iteration 1" },
  render: () => (
    <Viewport scroll={scroll}>
      <SprintTree>
        <SprintGroup
          {...ITERATION}
          sprint={SPRINT}
          stickyTop={TOOLBAR}
          collapsed={collapsed}
          {...(collapsed
            ? {
                // A folded sprint keeps its working-on cards under the header; they scroll under it.
                kept: AGILE.groups[0]!.cards.map((c, i) => (
                  <WorkItemCard
                    key={c.id}
                    {...cardProps(c, { here: true, hereKind: i % 2 ? "worktree" : "current" })}
                  />
                )),
              }
            : {})}
        >
          {collapsed
            ? null
            : AGILE.groups[0]!.cards.map((c) => <WorkItemCard key={c.id} {...cardProps(c)} />)}
        </SprintGroup>
        <SprintGroup
          {...ITERATION}
          title="Iteration 2"
          badge="Starts 30 Nov"
          badgeTone="neutral"
          sprint={undefined}
          stickyTop={TOOLBAR}
        >
          {AGILE.groups[0]!.cards.slice(0, 2).map((c) => (
            <WorkItemCard key={`b${c.id}`} {...cardProps(c)} />
          ))}
        </SprintGroup>
      </SprintTree>
    </Viewport>
  ),
});
/** At the top: the header in the flow, no background, hairline or shadow. */
export const StickyAtTop: Story = sticky(0);
/** Scrolled: the header is stuck under the toolbar with the page background, a hairline and the card shadow. */
export const StickyStuck: Story = sticky(260);
/** A collapsed sprint's header sticks the same way, over its working-on cards (board section 9). */
export const StickyCollapsed: Story = {
  ...sticky(40, true),
  play: async ({ canvasElement }) => {
    const head = () => canvasElement.querySelector<HTMLElement>("[data-sticky]");
    for (let i = 0; i < 60 && !head()?.hasAttribute("data-stuck"); i++)
      await new Promise((r) => setTimeout(r, 50));
    const toolbar = canvasElement.querySelector<HTMLElement>('[data-testid="story-toolbar"]');
    await expect(head()?.hasAttribute("data-stuck"), "the header is stuck").toBe(true);
    await expect(
      head()!.getBoundingClientRect().top,
      "header top at the toolbar's bottom",
    ).toBeCloseTo(toolbar!.getBoundingClientRect().bottom, 0);
  },
};

const KEPT = (
  <>
    <WorkItemCard {...cardProps(cardsOf(1)[0]!, { here: true, hereKind: "current" })} />
    <WorkItemCard
      {...cardProps(AGILE.groups[0]!.cards[1]!, { here: true, hereKind: "worktree" })}
    />
  </>
);
/** Folded: the header, then the working-on cards (this window's branch first, then worktrees) (019 FR-006). */
export const CollapsedWorkingOn: Story = {
  args: { ...ITERATION, sprint: SPRINT, collapsed: true, kept: KEPT },
};
export const CollapsedWorkingOnCompact: Story = {
  args: {
    ...ITERATION,
    sprint: SPRINT,
    collapsed: true,
    kept: (
      <>
        <WorkItemCard
          {...cardProps(cardsOf(1)[0]!, { here: true, hereKind: "current" })}
          density="compact"
        />
        <WorkItemCard
          {...cardProps(AGILE.groups[0]!.cards[1]!, { here: true, hereKind: "worktree" })}
          density="compact"
        />
      </>
    ),
  },
};
