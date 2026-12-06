/** The arrows of the Release planner: which dependencies are drawn between which boxes, and their routes. Pure, in pixels of the board */
import type { PlannerItem } from "./items";
import type { ArrowKind, FeatureArrow, PlannerArrow, RelatedLink } from "./links";
import {
  chevronPath,
  entrySide,
  isLongLink,
  roundedPath,
  routeArrow,
  routeEnd,
  routeStart,
  spreadTags,
  TAG_STEP,
  tagSpots,
  tagWidth,
  type Box,
  type EntrySide,
  type Pt,
  type RouteContext,
  type TagSpot,
} from "./routes";

/** What an arrow ends on: a card, the card of its closed Feature or Epic at its sprint, or a "+N more" button */
export interface Endpoint {
  rect: Box;
  lane: string;
  /** The cards whose hover brings the arrow to full strength, as the page names them (`card:12`, `feat:3`) */
  tokens: string[];
  /** A real card (or a "+N more" button): at least one end of a link between two cards is */
  real: boolean;
  /**
   * The x of the sprint boundaries of the cadence of this end's lane, sorted: the rail of an arrow leaving it runs in the
   * inset gap at the boundary of its sprint. The scene's boundaries when left out
   */
  boundaries?: readonly number[];
  /** The id of the item the end stands for when it is not its own card: shown as "#id · S124" */
  tag?: string;
  /** The `data-hover` token of the card that is drawn for this end, the one a click on a tag flashes (Rule PLANNER-67) */
  flash?: string;
  /** The item is hidden behind "+N more"; a click on a tag opens this row first, then goes to the item */
  reveal?: Reveal;
}

/** A row to open before going to an item hidden in it (Rule PLANNER-62) */
export interface Reveal {
  row: string;
  id: number;
}

export interface ArrowScene {
  /** Pixels per week of the board: far links are told by weeks */
  pxPerWeek: number;
  /** The x of the sprint boundaries of the board, for the ends that carry none of their own */
  boundaries: readonly number[];
  /** Distance between two rows of cards, for the "about 6 rows away" test */
  rowPitch: number;
  entry: "auto" | "bottom";
  /** The end of a dependency on the card of an item */
  card: (id: number) => Endpoint | undefined;
  /** "S124": the sprint of an item, for the tag of the item at the other end */
  sprintTag?: (id: number) => string | undefined;
  /** The end of a roll-up on a Feature: its card, or its folded Epic; undefined when it is open or not drawn */
  feature?: (id: number) => Endpoint | undefined;
}

// Rule PLANNER-60
/**
 * The tag of a dependency between two cards, one at each end: it shows on hover only when the end it leads to is not
 * entirely on screen (or is hidden behind "+N more")
 */
export interface Tag {
  /** The work item at the other end, named by the tag: its hover card shows on the tag (Rule PLANNER-60) */
  id: number;
  /** The other end is in another lane: its hover card names its team */
  team: boolean;
  text: string;
  x: number;
  y: number;
  /** The text starts at x, ends at it, or is centred on it (on a vertical piece of the route) */
  align: "start" | "end" | "center";
  /** The other end: a click scrolls there */
  goto?: Box;
  /** The cards to flash (`data-hover` tokens) after the scroll: the destination, and this end for "← Back" (Rule PLANNER-67) */
  flash?: { to?: string; from?: string };
  /** The other end is hidden behind "+N more": its row opens first (Rule PLANNER-62) */
  reveal?: Reveal;
  tip: string;
}

/** A click on the tag of a long link: scroll to the other end and flash it (Rule PLANNER-60, PLANNER-67) */
export type GoTo = (box: Box, flash?: Tag["flash"], reveal?: Reveal) => void;

export interface DrawnArrow {
  key: string;
  kind: ArrowKind;
  /** The whole route, with its head */
  d?: string;
  /** Neighbours side by side: a chevron in the gap instead of a line (Rule PLANNER-57) */
  chevron?: string;
  /** A long link: two dashed stubs, the first and last pieces of the route, until a card is hovered (Rule PLANNER-60) */
  long?: { out: string; into: string };
  /** A dependency between two cards: the tag near each end, shown on hover when the other end is off screen (Rule PLANNER-60) */
  tags?: Tag[];
  /** A roll-up: the number of links, where it sits */
  count?: number;
  /** The length of the route in px, for the light that runs along it (Rule PLANNER-161) */
  len?: number;
  lx: number;
  ly: number;
  /** The end on a closed Feature or Epic names the item and its sprint: "#60188 · S124" */
  label?: { text: string; x: number; y: number };
  /** The two ends of a dependency between two cards (a roll-up has none: it is never written, Rule PLANNER-86) */
  link?: { from: number; to: number };
  /** The hover tokens of both ends, space separated */
  ids: string;
  /**
   * An end lies in a closed Feature or a folded Epic: the items a click on the arrow brings out, and the card to keep
   * still on screen meanwhile (Rules PLANNER-159, PLANNER-160)
   */
  unfold?: { ids: number[]; anchor?: string };
  tip: string;
  /** For the windowing: the pixels it covers */
  y0: number;
  y1: number;
  x0: number;
  x1: number;
}

export interface DrawnRelated {
  key: string;
  /** The two cards of the Related link */
  a: number;
  b: number;
  d: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const KIND_WORDS: Readonly<Record<ArrowKind, string>> = {
  earlier: "planned earlier",
  same: "in the same sprint (allowed when both fit)",
  late: "planned later: it comes too late",
  unplanned: "the predecessor is not planned in a sprint yet",
  toUnplanned: "the successor is not planned in a sprint yet",
};

/** A dotted line for a generic link: from the nearest sides of the two boxes */
export function relatedPath(a: Box, b: Box): string {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const x1 = left.x + left.w;
  const x2 = right.x;
  const y1 = left.y + left.h / 2;
  const y2 = right.y + right.h / 2;
  if (x2 > x1 + 8) {
    return `M ${String(x1)} ${String(y1)} L ${String(x1 + 8)} ${String(y1)} L ${String(x2 - 8)} ${String(
      y2,
    )} L ${String(x2)} ${String(y2)}`;
  }
  // Same days: down the left side
  const x = Math.min(a.x, b.x) - 6;
  return `M ${String(a.x)} ${String(a.y + a.h / 2)} L ${String(x)} ${String(a.y + a.h / 2)} L ${String(x)} ${String(
    b.y + b.h / 2,
  )} L ${String(b.x)} ${String(b.y + b.h / 2)}`;
}

const bounds = (...rects: Box[]): Pick<DrawnArrow, "x0" | "x1" | "y0" | "y1"> => ({
  x0: Math.min(...rects.map((rect) => rect.x)) - 60,
  x1: Math.max(...rects.map((rect) => rect.x + rect.w)) + 60,
  y0: Math.min(...rects.map((rect) => rect.y)) - 16,
  y1: Math.max(...rects.map((rect) => rect.y + rect.h)) + 16,
});

const WORST: readonly ArrowKind[] = ["late", "same", "unplanned", "toUnplanned", "earlier"];

const rectKey = (box: Box): string =>
  `${String(box.x)},${String(box.y)},${String(box.w)},${String(box.h)}`;

interface Pending {
  key: string;
  kind: ArrowKind;
  from: Endpoint;
  to: Endpoint;
  count?: number;
  link?: { from: number; to: number };
  /** A roll-up: the pairs of Features it stands for */
  pairs?: [number, number][];
  tip: string;
}

// Rule PLANNER-159
/** What a click on an arrow unfolds: the items at its ends that have no card of their own (a closed Feature or a folded Epic) */
function unfoldOf(
  entry: Pending,
  linksOf: (pairs: readonly [number, number][]) => number[],
): DrawnArrow["unfold"] {
  if (entry.link) {
    const ids = [
      ...(entry.from.real || entry.from.reveal ? [] : [entry.link.from]),
      ...(entry.to.real || entry.to.reveal ? [] : [entry.link.to]),
    ];
    const anchor = [entry.from, entry.to].find((end) => end.real)?.flash;
    return ids.length ? { ids, anchor } : undefined;
  }
  const ids = entry.pairs ? linksOf(entry.pairs) : [];
  return ids.length ? { ids, anchor: entry.from.flash } : undefined;
}

function isLong(entry: Pending, scene: ArrowScene): boolean {
  return (
    entry.link !== undefined &&
    entry.from.real &&
    entry.to.real &&
    isLongLink(entry.from.rect, entry.to.rect, {
      sameLane: entry.from.lane === entry.to.lane,
      rowPitch: scene.rowPitch,
      pxPerWeek: scene.pxPerWeek,
    })
  );
}

// Rules PLANNER-32, PLANNER-55, PLANNER-56, PLANNER-58, PLANNER-60
/**
 * The arrows to draw, on rails. A dependency between two cards of requirements, or from one to an open bug, is drawn when one end is a
 * card (of an open Feature, or a person's): the other end is a card too, or the closed Feature or
 * folded Epic at the sprint of the item (with its id and sprint), or the "+N more" button that hides it. With Bugs
 * hidden, an arrow to a Bug is not drawn. Two closed Features, or Features under a folded Epic, get a roll-up with the
 * number of links, one per pair. Neighbours get a chevron; long links get stubs (they are drawn in full when a card of
 * theirs is hovered); a dependency between two cards gets a tag at each end; arrows that enter the same side of a card
 * get separate points. Related links are dotted
 * lines between two cards on screen
 */
export interface ArrowModel {
  items: readonly Pick<PlannerItem, "id" | "level" | "parentId">[];
  arrows: readonly PlannerArrow[];
  featureArrows: readonly FeatureArrow[];
  related: readonly RelatedLink[];
}

export function buildArrows(
  model: ArrowModel,
  scene: ArrowScene,
  show: { arrows: boolean; related: boolean; bugs: boolean },
  relatedBoxes?: ReadonlyMap<number, Box>,
): { arrows: DrawnArrow[]; related: DrawnRelated[] } {
  const pending: Pending[] = [];
  if (show.arrows) {
    const bugs = new Set(model.items.filter((item) => item.level === "bug").map((item) => item.id));
    for (const arrow of model.arrows) {
      if (!show.bugs && (bugs.has(arrow.from) || bugs.has(arrow.to))) {
        continue;
      }
      const from = scene.card(arrow.from);
      const to = scene.card(arrow.to);
      if (!from || !to || (!from.real && !to.real) || rectKey(from.rect) === rectKey(to.rect)) {
        continue;
      }
      pending.push({
        key: `${String(arrow.from)}>${String(arrow.to)}`,
        kind: arrow.kind,
        from,
        to,
        link: { from: arrow.from, to: arrow.to },
        tip: `#${String(arrow.from)} before #${String(arrow.to)}: ${KIND_WORDS[arrow.kind]}`,
      });
    }
    if (scene.feature) {
      const rolls = new Map<string, Pending>();
      for (const roll of model.featureArrows) {
        const from = scene.feature(roll.from);
        const to = scene.feature(roll.to);
        if (!from || !to || rectKey(from.rect) === rectKey(to.rect)) {
          continue;
        }
        const key = `F${rectKey(from.rect)}>${rectKey(to.rect)}`;
        const seen = rolls.get(key);
        if (seen) {
          seen.count = (seen.count ?? 0) + roll.count;
          seen.kind = WORST.indexOf(roll.worst) < WORST.indexOf(seen.kind) ? roll.worst : seen.kind;
          seen.from.tokens.push(...from.tokens);
          seen.to.tokens.push(...to.tokens);
          seen.pairs?.push([roll.from, roll.to]);
        } else {
          rolls.set(key, {
            key,
            kind: roll.worst,
            from: { ...from, tokens: [...from.tokens] },
            to: { ...to, tokens: [...to.tokens] },
            count: roll.count,
            pairs: [[roll.from, roll.to]],
            tip: "",
          });
        }
      }
      for (const roll of rolls.values()) {
        roll.tip = `${String(roll.count)} link${roll.count === 1 ? "" : "s"} between these cards, the worst ${
          KIND_WORDS[roll.kind]
        }`;
        pending.push(roll);
      }
    }
  }
  const featureOf = new Map(model.items.map((item) => [item.id, item.parentId]));
  const hiddenBugs = new Set(
    show.bugs ? [] : model.items.filter((item) => item.level === "bug").map((item) => item.id),
  );
  // The links a roll-up stands for: the ends of both sides
  const linksOf = (pairs: readonly [number, number][]): number[] => [
    ...new Set(
      model.arrows
        .filter(
          (link) =>
            !hiddenBugs.has(link.from) &&
            !hiddenBugs.has(link.to) &&
            pairs.some(
              ([from, to]) => featureOf.get(link.from) === from && featureOf.get(link.to) === to,
            ),
        )
        .flatMap((link) => [link.from, link.to]),
    ),
  ];
  // The rail of an arrow runs at the sprint boundary of its source (its cadence)
  const contextOf = (entry: Pending): RouteContext => ({
    boundaries: entry.from.boundaries ?? scene.boundaries,
    entry: scene.entry,
  });
  // Several arrows into one side of a card come in at separate points
  const entries = new Map<string, number>();
  const counts = new Map<string, number>();
  const sides = pending.map((entry) => {
    const long = isLong(entry, scene);
    const side: EntrySide = entrySide(entry.from.rect, entry.to.rect, contextOf(entry));
    const group = `${rectKey(entry.to.rect)}|${side}`;
    counts.set(group, (counts.get(group) ?? 0) + 1);
    return { group, long };
  });
  // Long links out of one card leave it at separate heights, on their own routes (Rule PLANNER-60)
  const stubSlots = new Map<number, [number, number]>();
  const outs = new Map<string, number[]>();
  pending.forEach((entry, index) => {
    if (sides[index]?.long && entry.link) {
      outs.set(rectKey(entry.from.rect), [...(outs.get(rectKey(entry.from.rect)) ?? []), index]);
    }
  });
  for (const members of outs.values()) {
    members.forEach((member, slot) => {
      stubSlots.set(member, [slot, members.length]);
    });
  }
  // Which way each tag moves when another one is in its place (Rule PLANNER-60)
  const slides = new Map<Tag, Pt | undefined>();
  // The hover tokens of a tag's arrow: only tags that can show together (a card in common) keep clear of each other
  const keysOf = new Map<Tag, string[]>();
  const arrows = pending.map((entry, index): DrawnArrow => {
    const { group, long } = sides[index] ?? { group: "", long: false };
    const slot = entries.get(group) ?? 0;
    entries.set(group, slot + 1);
    const ids = [...new Set([...entry.from.tokens, ...entry.to.tokens])].join(" ");
    const common = {
      key: entry.key,
      kind: entry.kind,
      link: entry.link,
      ids,
      unfold: unfoldOf(entry, linksOf),
      tip: entry.tip,
      ...bounds(entry.from.rect, entry.to.rect),
    };
    // Rule PLANNER-60: the long links of one card leave it at separate heights, on their own routes
    const exit = long ? stubSlots.get(index) : undefined;
    const exitDy = exit ? (exit[0] - (exit[1] - 1) / 2) * TAG_STEP : 0;
    const route = routeArrow(
      entry.from.rect,
      entry.to.rect,
      contextOf(entry),
      slot,
      counts.get(group) ?? 1,
      exitDy,
    );
    const last = route.points.at(-1);
    const mid = route.points.at(Math.floor(route.points.length / 2));
    const len = Math.round(
      route.points.reduce(
        (sum, point, at) =>
          at === 0
            ? 0
            : sum +
              Math.hypot(
                point.x - (route.points[at - 1]?.x ?? point.x),
                point.y - (route.points[at - 1]?.y ?? point.y),
              ),
        0,
      ),
    );
    const roll = {
      count: entry.count,
      len,
      lx: mid?.x ?? entry.from.rect.x,
      ly: mid?.y ?? entry.from.rect.y,
    };
    const label = (): DrawnArrow["label"] => {
      const tagged = entry.to.tag === undefined ? entry.from : entry.to;
      const where = entry.to.tag === undefined ? route.points.at(0) : last;
      return tagged.tag === undefined || !where
        ? undefined
        : { text: tagged.tag, x: where.x + 4, y: where.y - 8 };
    };
    if (route.kind === "chevron") {
      return {
        ...common,
        ...roll,
        lx: entry.to.rect.x - 4,
        ly: entry.to.rect.y,
        chevron: chevronPath(entry.from.rect, entry.to.rect),
      };
    }
    const link = entry.link;
    if (!link || !entry.from.real || !entry.to.real) {
      return { ...common, ...roll, d: roundedPath(route.points), label: label() };
    }
    // Rule PLANNER-60: a tag at each end of a dependency between two cards, on its route
    const other = (id: number, from: boolean): string => {
      const sprint = scene.sprintTag?.(id);
      return `${from ? "← " : "→ "}#${String(id)}${sprint ? ` · ${sprint}` : ""}`;
    };
    const team = entry.from.lane !== entry.to.lane;
    const tag = (out: boolean, { slide, ...spot }: TagSpot): Tag => {
      const there = out ? entry.to : entry.from;
      const here = out ? entry.from : entry.to;
      const made: Tag = {
        id: out ? link.to : link.from,
        team,
        text: other(out ? link.to : link.from, !out),
        ...spot,
        goto: there.rect,
        flash: { to: there.flash, from: here.flash },
        reveal: there.reveal,
        tip: `${out ? "Successor" : "Predecessor"} off screen: click to go there`,
      };
      slides.set(made, slide);
      keysOf.set(made, ids.split(" "));
      return made;
    };
    const spots = tagSpots(route.points, entry.from.rect, entry.to.rect);
    return {
      ...common,
      ...roll,
      d: roundedPath(route.points),
      label: label(),
      tags: [tag(true, spots.out), tag(false, spots.into)],
      ...(long
        ? {
            long: {
              out: roundedPath(routeStart(route.points), 4),
              into: roundedPath(routeEnd(route.points), 4),
            },
          }
        : {}),
    };
  });
  // Rule PLANNER-60: no tag covers another one that can show with it, in either layout
  const tags = arrows.flatMap((arrow) => arrow.tags ?? []);
  const spread = spreadTags(
    tags.map((tag) => ({
      ...tag,
      slide: slides.get(tag),
      width: tagWidth(tag.text),
      keys: keysOf.get(tag),
    })),
  );
  tags.forEach((tag, index) => {
    tag.x = spread[index]?.x ?? tag.x;
    tag.y = spread[index]?.y ?? tag.y;
  });
  const related: DrawnRelated[] = [];
  if (show.related && relatedBoxes) {
    for (const link of model.related) {
      const a = relatedBoxes.get(link.a);
      const b = relatedBoxes.get(link.b);
      if (a && b) {
        related.push({
          key: `${String(link.a)}~${String(link.b)}`,
          a: link.a,
          b: link.b,
          d: relatedPath(a, b),
          ...bounds(a, b),
        });
      }
    }
  }
  return { arrows, related };
}
