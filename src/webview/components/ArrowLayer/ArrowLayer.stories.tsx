import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef } from "react";
import { expect } from "storybook/test";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import {
  buildArrows,
  type ArrowModel,
  type ArrowScene,
  type Endpoint,
} from "../../../core/planner/arrows.ts";
import type { PlannerArrow } from "../../../core/planner/links.ts";
import type { Box } from "../../../core/planner/routes.ts";
import { ArrowLayer } from "./ArrowLayer.tsx";
import s from "./ArrowLayerStories.module.css";

// Arrows over plain boxes: sprints of 160 px, cards of 140 x 48 inset by 10 px, rows 64 px apart (panels are >= 600 px wide).
const X0 = 0;
const SPRINT = 120;
const bounds = (width: number, step = SPRINT) =>
  Array.from({ length: Math.floor(width / step) + 1 }, (_, k) => X0 + k * step);
const box = (sprint: number, row: number, w = 100, h = 48): Box => ({
  x: X0 + sprint * SPRINT + 10,
  y: 20 + row * 64,
  w,
  h,
});

interface Card {
  id: number;
  tip: "item" | "feature" | "epic";
  rect: Box;
  title: string;
}

interface StageProps {
  cards: Card[];
  ends: Record<number, Endpoint>;
  arrows?: PlannerArrow[];
  rolls?: ArrowModel["featureArrows"];
  features?: Record<number, Endpoint>;
  width?: number;
  height?: number;
  /** The id of the card hovered once drawn. */
  hover?: number;
  /** Every other end is off screen: the tags of a hovered link show. */
  offScreen?: boolean;
  items?: ArrowModel["items"];
  related?: ArrowModel["related"];
  /** The "Generic links" option: the Related lines are drawn (default on here). */
  genericLinks?: boolean;
  sprintTag?: ArrowScene["sprintTag"];
  lit?: ReadonlySet<string>;
  litStrength?: "resting" | "full";
  chain?: string;
}

function Stage({
  cards,
  ends,
  arrows = [],
  rolls = [],
  features,
  width = 560,
  height = 280,
  hover,
  offScreen = false,
  items,
  related = [],
  genericLinks = true,
  sprintTag,
  lit,
  litStrength,
  chain,
}: StageProps) {
  const scene: ArrowScene = {
    pxPerWeek: 80,
    boundaries: bounds(width),
    rowPitch: 64,
    entry: "auto",
    card: (id) => ends[id],
    ...(features ? { feature: (id: number) => features[id] } : {}),
    ...(sprintTag ? { sprintTag } : {}),
  };
  const model: ArrowModel = {
    items: items ?? cards.map((c) => ({ id: c.id, level: "requirement" as const, parentId: 1 })),
    arrows,
    featureArrows: rolls,
    related,
  };
  const drawn = buildArrows(
    model,
    scene,
    { arrows: true, related: genericLinks, bugs: true },
    new Map(cards.map((c) => [c.id, c.rect])),
  );
  return (
    <div className={s.stage} style={{ width, height }}>
      {cards.map((c) => (
        <div
          key={c.id}
          className={s.card}
          data-id={c.id}
          data-tip={c.tip}
          style={{ left: c.rect.x, top: c.rect.y, width: c.rect.w, height: c.rect.h }}
        >
          {c.title}
        </div>
      ))}
      <ArrowLayer
        arrows={drawn.arrows}
        related={drawn.related}
        width={width}
        height={height}
        inView={() => !offScreen}
        onUnfold={() => undefined}
        onGoTo={() => undefined}
        {...(lit ? { lit } : {})}
        {...(litStrength ? { litStrength } : {})}
        {...(chain ? { chain } : {})}
      />
      {hover === undefined ? null : <HoverOn id={hover} />}
    </div>
  );
}

/** Hovers a card once the layer is in the page (what the pointer does). */
function HoverOn({ id }: { id: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      ref.current?.parentElement
        ?.querySelector(`[data-id="${String(id)}"]`)
        ?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
    }, 50);
    return () => window.clearTimeout(timer);
  }, [id]);
  return <span ref={ref} className={s.hover} />;
}

const end = (id: number, rect: Box, lane = "Team A", extra: Partial<Endpoint> = {}): Endpoint => ({
  rect,
  lane,
  tokens: [`item:${String(id)}`],
  real: true,
  ...extra,
});
const card = (id: number, rect: Box, title: string): Card => ({ id, tip: "item", rect, title });

const meta = {
  title: "Layout/ArrowLayer",
  component: ArrowLayer,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    layout: "padded",
  },
} satisfies Meta<typeof ArrowLayer>;
export default meta;
type Story = StoryObj<typeof meta>;

const noArgs = { arrows: [], related: [], width: 0, height: 0 };

const restCards = [
  card(1, box(0, 0), "#1 Pay with a saved card"),
  card(2, box(1, 0), "#2 Validate the address"),
  card(3, box(2, 1), "#3 Show the order total"),
  card(4, box(0, 2), "#4 Tokenise the card"),
  card(5, box(3, 3), "#5 Refund the order"),
];
const restEnds = Object.fromEntries(restCards.map((c) => [c.id, end(c.id, c.rect)]));
const restArrows: PlannerArrow[] = [
  { from: 1, to: 2, kind: "earlier" },
  { from: 2, to: 3, kind: "same" },
  { from: 4, to: 3, kind: "earlier" },
  { from: 5, to: 4, kind: "late" },
];

/** At rest: faint, blue to an earlier sprint, amber in the same one, red when the predecessor comes later. */
export const Rest: Story = {
  args: noArgs,
  render: () => <Stage cards={restCards} ends={restEnds} arrows={restArrows} />,
};

/** A card hovered: its arrows come to full strength and a light runs along them. */
export const Hover: Story = {
  args: noArgs,
  render: () => <Stage cards={restCards} ends={restEnds} arrows={restArrows} hover={4} />,
};

const farCards = [
  card(1, box(0, 0), "#1 Export orders"),
  card(2, box(3, 1), "#2 Report on exports"),
  card(3, box(1, 2), "#3 Pick the format"),
];
const farEnds = Object.fromEntries(
  farCards.map((c) => [c.id, end(c.id, c.rect, c.id === 1 ? "Team A" : "Team B")]),
);
const far = {
  cards: farCards,
  ends: farEnds,
  arrows: [{ from: 1, to: 2, kind: "same" as const }],
  width: 560,
  height: 240,
  sprintTag: (id: number) => (id === 1 ? "S41" : "S45"),
};

/** A long link at rest: two dashed stubs, none of the route. */
export const LongLinkStubs: Story = {
  args: noArgs,
  render: () => (
    <Stage
      {...far}
      cards={[...far.cards, card(9, box(0, 3), "#9 Another far one")]}
      ends={{ ...far.ends, 9: end(9, box(0, 3), "Team B") }}
      arrows={[
        { from: 1, to: 9, kind: "earlier" },
        { from: 1, to: 2, kind: "same" },
      ]}
      height={260}
    />
  ),
};

/** A long link hovered with the other end off screen: the whole route, a tag at each end that goes there. */
export const LongLinkTags: Story = {
  args: noArgs,
  render: () => <Stage {...far} hover={1} offScreen />,
};

const fCards: Card[] = [
  { id: 10, tip: "feature", rect: box(0, 0, 300, 24), title: "Feature: One-page checkout" },
  { id: 20, tip: "feature", rect: box(2, 1, 300, 24), title: "Feature: Saved options" },
  { id: 30, tip: "epic", rect: box(1, 3, 300, 28), title: "Epic: Notifications (folded)" },
];
const fEnd = (id: number, rect: Box, tip: string): Endpoint => ({
  rect,
  lane: "Team A",
  tokens: [`${tip}:${String(id)}`],
  real: false,
  flash: `${tip}:${String(id)}`,
});
const rollFeatures = {
  10: fEnd(10, fCards[0]?.rect ?? box(0, 0), "feat"),
  20: fEnd(20, fCards[1]?.rect ?? box(0, 0), "feat"),
  30: fEnd(30, fCards[2]?.rect ?? box(0, 0), "epic"),
};

const restRelated: ArrowModel["related"] = [
  { a: 1, b: 4 },
  { a: 2, b: 5 },
];

/** Generic links on: the Related links between drawn cards are dotted lines next to the arrows. */
export const RelatedRest: Story = {
  args: noArgs,
  render: () => (
    <Stage cards={restCards} ends={restEnds} arrows={restArrows} related={restRelated} />
  ),
};

/** A card hovered: its Related lines stay dotted; the arrows of the card come to full strength. */
export const RelatedHover: Story = {
  args: noArgs,
  render: () => (
    <Stage cards={restCards} ends={restEnds} arrows={restArrows} related={restRelated} hover={1} />
  ),
};

/** Generic links off (the default): the same Related links are not drawn. */
export const RelatedOff: Story = {
  args: noArgs,
  render: () => (
    <Stage
      cards={restCards}
      ends={restEnds}
      arrows={restArrows}
      related={restRelated}
      genericLinks={false}
    />
  ),
};

/** A roll-up between closed Features and a folded Epic: one line with the number of links; a click unfolds. */
export const RollUp: Story = {
  args: noArgs,
  render: () => (
    <Stage
      cards={fCards}
      ends={{}}
      items={[]}
      features={rollFeatures}
      rolls={[
        { from: 10, to: 20, count: 3, worst: "late" },
        { from: 20, to: 30, count: 1, worst: "earlier" },
      ]}
      height={260}
    />
  ),
};

/** An arrow from an open Feature into a closed one: the end names the item and its sprint ("#7 · S43"); a click opens it. */
export const IntoClosedFeature: Story = {
  args: noArgs,
  render: () => {
    const closed = box(1, 2, 300, 24);
    const items = [
      { id: 1, level: "requirement" as const, parentId: 10 },
      { id: 7, level: "requirement" as const, parentId: 20 },
    ];
    return (
      <Stage
        cards={[
          card(1, box(0, 0), "#1 Validate the address"),
          { id: 20, tip: "feature", rect: closed, title: "Feature: Saved options" },
        ]}
        ends={{
          1: end(1, box(0, 0)),
          7: {
            rect: { ...closed, x: closed.x + 160, w: 140 },
            lane: "Team A",
            tokens: ["item:7", "feat:20"],
            real: false,
            tag: "#7 · S43",
            flash: "feat:20",
          },
        }}
        items={items}
        arrows={[{ from: 1, to: 7, kind: "earlier" }]}
        height={200}
      />
    );
  },
};

/** A late dependency across two cadences (sprints of 2 and 3 weeks): red, and its rail runs at its source's own sprint boundary. */
export const LateAcrossCadences: Story = {
  args: noArgs,
  render: () => {
    const a = box(3, 0);
    const c: Box = { x: 10 + 180, y: 20 + 64 * 3, w: 150, h: 48 };
    return (
      <Stage
        cards={[card(1, a, "#1 Team A, sprint 4"), card(2, c, "#2 Team C, iteration 2")]}
        ends={{
          1: end(1, a, "Team A", { boundaries: bounds(560, 120) }),
          2: end(2, c, "Team C", { boundaries: bounds(560, 180) }),
        }}
        arrows={[{ from: 1, to: 2, kind: "late" }]}
        height={260}
        hover={1}
      />
    );
  },
};

const found: ReadonlySet<string> = new Set(["item:1"]);

/** #4 has the long link: its whole route and both tags show. */
const foundLong: ReadonlySet<string> = new Set(["item:4"]);

/** The strength each arrow of the canvas is drawn with, in order. */
const strengths = (canvas: HTMLElement) =>
  Array.from(canvas.querySelectorAll("[data-arrow]"), (a) => a.getAttribute("data-strength"));

/** Searching, #1 matches: its arrow stays as with no search, the others nearly disappear. */
export const FindResting: Story = {
  args: noArgs,
  render: () => <Stage cards={restCards} ends={restEnds} arrows={restArrows} lit={found} />,
  play: async ({ canvasElement }) => {
    await expect(strengths(canvasElement).filter((v) => v === null)).toHaveLength(1);
    await expect(strengths(canvasElement).filter((v) => v === "outside")).toHaveLength(3);
  },
};

/** `filterArrows` set to `full`, #4 matches: its arrows are drawn as on hover. */
export const FindFull: Story = {
  args: noArgs,
  render: () => (
    <Stage
      cards={restCards}
      ends={restEnds}
      arrows={restArrows}
      lit={foundLong}
      litStrength="full"
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(strengths(canvasElement).filter((v) => v === "lit")).toHaveLength(2);
    await expect(strengths(canvasElement).filter((v) => v === "outside")).toHaveLength(2);
  },
};

/** The chain of #4: only its two arrows, at full strength although the setting says resting. */
export const Chain: Story = {
  args: noArgs,
  render: () => (
    <Stage
      cards={restCards}
      ends={restEnds}
      arrows={restArrows}
      litStrength="resting"
      chain="item:4"
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(strengths(canvasElement).filter((v) => v === "lit")).toHaveLength(2);
    await expect(strengths(canvasElement).filter((v) => v === "outside")).toHaveLength(2);
  },
};
