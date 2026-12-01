// The boards of the "Sprint sidebar" canvas, as data: layout (plain elements) and the Boards UI
// components they mount with their props. A board never holds a component's markup or CSS: the
// generator turns each tree into `<x-import component-from-global-scope="BoardsUI.<Name>">` for the
// canvas, and the local render mounts the same tree with React.

import { SECTION_ORDER } from "../src/webview/components/StatusSection/sections.ts";
import {
  BANNERS,
  CONTEXT_CARD,
  CUSTOM,
  type Card,
  type Group,
  type Project,
  AGILE,
  SCRUM,
  SCRUM_24,
  NEW,
  COMMITTED,
  DONE,
  UNKNOWN_CARD,
  VIEW_STATES,
  filterGroups,
  searchHints,
  workTabs,
} from "./data.ts";

export type Child = Node | string;
export interface Node {
  /** A plain element (layout only)… */
  tag?: "div" | "span";
  style?: Record<string, string | number>;
  /** …or a Boards UI component, by its export name. */
  component?: string;
  props?: Record<string, unknown>;
  children?: Child[];
}

export type ThemeId = "dark" | "light" | "hc-dark" | "hc-light";

export interface Board {
  file: string;
  title: string;
  w: number;
  h: number;
  x: number;
  y: number;
  page?: string;
  /** A sidebar board: the fit check measures its tree against the board's height. */
  sidebar?: boolean;
  root: Node;
}

const c = (component: string, props: Record<string, unknown> = {}, ...children: Child[]): Node => ({
  component,
  props,
  children,
});
const div = (style: Record<string, string | number>, ...children: Child[]): Node => ({
  tag: "div",
  style,
  children,
});
const caption = (text: string) =>
  div({ font: "500 11px/14px var(--font-mono)", color: "var(--fg-muted)" }, text);

interface Look {
  /** 010: the density of the Work tab's cards; `unfolded` cards stay normal in compact. */
  density?: "normal" | "compact";
  unfolded?: number[];
  selected?: number;
  hovered?: number;
  focused?: number;
  expandClosed?: boolean;
  banner?: keyof typeof BANNERS;
}

/** What the ported card draws from a card of the design data. */
const cardProps = (p: Card) => ({
  card: p.card,
  type: p.type,
  state: p.state,
  ...(p.menuLevel ? { menuLevel: p.menuLevel } : {}),
  ...(p.predecessors ? { predecessors: p.predecessors } : {}),
  ...(p.changed ? { changed: true } : {}),
});

const card = (p: Card, look: Look, level = 3) =>
  c("WorkItemCard", {
    ...cardProps(p),
    level,
    ...(look.density === "compact" && !look.unfolded?.includes(p.id) ? { density: "compact" } : {}),
    ...(look.selected === p.id ? { selected: true } : {}),
  });

function group(g: Group, look: Look): Node {
  const { cards, closed, ...header } = g;
  // No state sections: the open cards follow the sprint header, in progress first (018 FR-001).
  const ordered = SECTION_ORDER.flatMap((category) =>
    cards.filter((x) => x.state.category === category),
  );
  const fold = closed.length
    ? [
        c(
          "ClosedRow",
          { count: closed.length, expanded: Boolean(look.expandClosed) },
          ...(look.expandClosed ? closed.map((x) => card(x, look)) : []),
        ),
      ]
    : [];
  return c("SprintGroup", header, ...ordered.map((x) => card(x, look)), ...fold);
}

/** VS Code's own view title bar, drawn for context (native, not part of the webview). */
const chrome = () =>
  div(
    {
      display: "flex",
      alignItems: "center",
      height: 35,
      padding: "0 8px 0 20px",
      font: "600 11px/35px system-ui",
      letterSpacing: ".04em",
      textTransform: "uppercase",
      color: "var(--fg-muted)",
      background: "var(--bg)",
    },
    { tag: "span", style: { flex: 1 }, children: ["My sprint work"] },
    c("Button", { variant: "icon", icon: "refresh", label: "Refresh" }),
    c("Button", { variant: "icon", icon: "more", label: "More actions" }),
  );

/** The Work tab's toolbar (010 story 4): search, density, and the funnel with its panel. */
function toolbar(
  p: Pick<Project, "groups">,
  look: Look,
  opts: { search?: string; noMatch?: boolean; open?: boolean; hidden?: string[] } = {},
): Node {
  const hidden = opts.hidden ?? [];
  return div(
    { display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 6, paddingRight: 4 },
    c("SearchBox", {
      value: opts.search ?? "",
      placeholders: searchHints(p),
      ...(opts.noMatch ? { noMatch: true } : {}),
    }),
    c("DensityToggle", { value: look.density ?? "normal" }),
    c("FilterPanel", {
      open: Boolean(opts.open),
      groups: filterGroups(p, hidden),
      hiddenInUse: hidden.length,
    }),
  );
}

function sidebar(p: Project, width: number, height: number, theme: ThemeId, look: Look = {}): Node {
  const banner = look.banner ? [c("Banner", { ...BANNERS[look.banner] })] : [];
  return c(
    "Theme",
    { theme },
    div(
      { width, height, overflow: "hidden", borderRight: "1px solid var(--hairline)" },
      chrome(),
      c(
        "SidebarView",
        {},
        ...banner,
        // 010 story 1: the sprint strip and the tabs above the list (slice A: Work alone).
        ...(p.strip ? [c("SprintStrip", { ...p.strip })] : []),
        ...(p.strip ? [c("SidebarTabs", { tabs: workTabs(p), selected: "work" })] : []),
        ...(p.strip ? [toolbar(p, look)] : []),
        c("SprintTree", {}, ...p.groups.map((g) => group(g, look))),
      ),
    ),
  );
}

function stage(theme: ThemeId, w: number, ...columns: Node[]): Node {
  return c(
    "Theme",
    { theme },
    div(
      {
        width: w,
        padding: 24,
        display: "flex",
        flexWrap: "wrap",
        gap: 24,
        alignItems: "flex-start",
        alignContent: "flex-start",
        boxSizing: "border-box",
      },
      ...columns,
    ),
  );
}

const column = (title: string, ...inner: Child[]) =>
  div(
    { display: "flex", flexDirection: "column", gap: 8, width: 300 },
    caption(title),
    div(
      { border: "1px solid var(--hairline)", borderRadius: 8, overflow: "hidden" },
      c("SidebarView", {}, ...inner),
    ),
  );
const tree = (...items: Child[]) => c("SprintTree", {}, ...items);
const cardsIn = (...cards: Node[]) =>
  tree(c("StatusSection", { category: "InProgress", count: cards.length }, ...cards));

// ---------------------------------------------------------------- boards

const SIDEBARS: [string, string, Project, [number, ThemeId, Look][], number][] = [
  [
    "agile",
    "Agile",
    AGILE,
    [
      [260, "light", {}],
      [300, "dark", { hovered: 16 }],
      [340, "dark", { selected: 20, expandClosed: true }],
    ],
    880,
  ],
  [
    "scrum",
    "Scrum",
    SCRUM,
    [
      [260, "hc-dark", { focused: 28 }],
      [300, "light", { selected: 24, banner: "stale" }],
      [340, "dark", {}],
    ],
    1320,
  ],
  [
    "custom",
    "Inherited process (Agile Custom)",
    CUSTOM,
    [
      [260, "dark", {}],
      [300, "hc-light", {}],
      [340, "light", { expandClosed: true, banner: "throttled" }],
    ],
    1240,
  ],
];

export interface Note {
  x: number;
  y: number;
  text: string;
  kind?: "title1";
  maxW?: number;
  w?: number;
  page?: string;
}

export function buildBoards(): { boards: Board[]; notes: Record<string, Note> } {
  const boards: Board[] = [];
  const notes: Record<string, Note> = {};
  let y = 0;
  for (const [key, label, project, cols, h] of SIDEBARS) {
    let x = 0;
    notes[`row-${key}`] = { x: 0, y: y - 240, text: label, kind: "title1", maxW: 1200 };
    for (const [w, theme, look] of cols) {
      const file = key === "agile" && w === 300 ? "Main.dc.html" : `${key}-${w}.dc.html`;
      boards.push({
        file,
        title: `${project.title} · ${w} px · ${theme}`,
        w,
        h,
        x,
        y,
        sidebar: true,
        root: sidebar(project, w, h, theme, look),
      });
      x += w + 80;
    }
    y += h + 360;
  }

  notes["row-work"] = {
    x: 0,
    y: y - 240,
    text: "Work tab: search, filters, density",
    kind: "title1",
    maxW: 1700,
  };
  for (const [i, theme] of (["dark", "light"] as const).entries()) {
    const [w, h] = [1050, 1120];
    const view = (...inner: Child[]) =>
      div(
        { border: "1px solid var(--hairline)", borderRadius: 8, overflow: "hidden" },
        c("SidebarView", {}, ...inner),
      );
    const col = (title: string, ...inner: Child[]) =>
      div(
        { display: "flex", flexDirection: "column", gap: 8, width: 300 },
        caption(title),
        view(...inner),
      );
    // Not started hidden: B Sprint 1 has only not-started cards, so its group is not drawn (FR-010).
    const scrumOpen = {
      ...SCRUM,
      groups: SCRUM.groups
        .map((g) => ({ ...g, cards: g.cards.filter((x) => x.state.category !== "Proposed") }))
        .filter((g) => g.cards.length + g.closed.length > 0),
    };
    boards.push({
      file: `work-${theme}.dc.html`,
      title: `Work tab · 300 px · ${theme}`,
      w,
      h,
      x: i * (w + 80),
      y,
      root: c(
        "Theme",
        { theme },
        div(
          { padding: 24, display: "flex", gap: 24, alignItems: "flex-start" },
          col(
            "filters open, Not started hidden (badge 1)",
            toolbar(SCRUM, {}, { open: true, hidden: ["Proposed"] }),
            c("SprintTree", {}, ...scrumOpen.groups.map((g) => group(g, {}))),
            c("Button", { variant: "ghost", block: true }, "5 hidden by filters"),
          ),
          col("a search with no match", toolbar(SCRUM, {}, { search: "refund", noMatch: true })),
          col(
            "compact, one card unfolded",
            toolbar(SCRUM, { density: "compact" }),
            c(
              "SprintTree",
              {},
              ...SCRUM.groups.map((g) => group(g, { density: "compact", unfolded: [24] })),
            ),
          ),
        ),
      ),
    });
  }
  y += 1120 + 360;

  notes["row-states"] = { x: 0, y: y - 240, text: "View states", kind: "title1", maxW: 1700 };
  for (const theme of ["dark", "light"] as const) {
    const kinds = ["loading", ...Object.keys(VIEW_STATES)] as const;
    const w = 5 * 300 + 4 * 16 + 48;
    const h = 2 * 380 + 16 + 48;
    const cell = (kind: string) =>
      div(
        { width: 300, border: "1px solid var(--hairline)", borderRadius: 8, overflow: "hidden" },
        c(
          "SidebarView",
          {},
          c("ViewState", {
            kind,
            ...(kind === "loading" ? {} : VIEW_STATES[kind as keyof typeof VIEW_STATES]),
            ...(kind === "signIn" ? { focusFirst: true } : {}),
          }),
        ),
      );
    const rowOf = (ks: readonly string[]) =>
      div({ display: "flex", gap: 16, alignItems: "flex-start" }, ...ks.map(cell));
    boards.push({
      file: `states-${theme}.dc.html`,
      title: `View states · 300 px · ${theme}`,
      w,
      h,
      x: 0,
      y,
      root: c(
        "Theme",
        { theme },
        div(
          { padding: 24, display: "flex", flexDirection: "column", gap: 16 },
          rowOf(kinds.slice(0, 5)),
          rowOf(kinds.slice(5)),
        ),
      ),
    });
    y += h + 120;
  }

  y += 240;
  notes["row-parts"] = { x: 0, y: y - 240, text: "Component states", kind: "title1", maxW: 1700 };
  const allDone = {
    ...SCRUM_24,
    markers: [],
    predecessors: [],
    tasks: SCRUM_24.tasks!.map((t) => ({ ...t, state: DONE })),
  };
  const scrum = SCRUM.groups[0]!;
  for (const theme of ["dark", "light", "hc-dark"] as const) {
    const w = 1700;
    const h = 1260;
    boards.push({
      file: `parts-${theme}.dc.html`,
      title: `Component states · ${theme}`,
      w,
      h,
      x: 0,
      y,
      root: stage(
        theme,
        w,
        column("rest", cardsIn(card(SCRUM_24, {}))),
        column("hover: lift, spotlight, quick actions", cardsIn(card(SCRUM_24, { hovered: 24 }))),
        column("selected", cardsIn(card(SCRUM_24, { selected: 24 }))),
        column("keyboard focus", cardsIn(card(SCRUM_24, { focused: 24 }))),
        column(
          "waiting chip, hovered",
          cardsIn(card(SCRUM_24, {})),
          div(
            { margin: "6px 0 0 30px" },
            c("WaitingTooltip", { predecessors: SCRUM_24.predecessors }),
          ),
        ),
        column("changed since you last looked", cardsIn(card(scrum.cards[2]!, {}))),
        column("all tasks done: folded", cardsIn(card(allDone, {}))),
        column(
          "assigned to someone else",
          cardsIn(card(CONTEXT_CARD, {})),
          div(
            { margin: "6px 0 0 30px" },
            c("WaitingTooltip", { predecessors: CONTEXT_CARD.predecessors }),
          ),
        ),
        column(
          "state no longer in the process",
          tree(c("StatusSection", { category: "Unknown", count: 1 }, card(UNKNOWN_CARD, {}))),
        ),
        column("banners", c("Banner", { ...BANNERS.throttled }), c("Banner", { ...BANNERS.stale })),
        column(
          "closed, unfolded",
          tree(
            c(
              "ClosedRow",
              { count: 2, expanded: true },
              ...AGILE.groups[0]!.closed.map((x) => card(x, {})),
            ),
          ),
        ),
        column(
          "status sections",
          tree(
            ...SECTION_ORDER.map((category, i) =>
              c("StatusSection", { category, count: [2, 3, 1, 1][i] }),
            ),
          ),
        ),
        column(
          "sprint headers",
          tree(
            c("SprintGroup", {
              title: "Sprint 3",
              badge: "Starts 16 Nov",
              subtitle: "16–27 Nov · My Scrum project Team",
            }),
            c("SprintGroup", {
              title: "Lone",
              badge: "Ended 14 Oct",
              subtitle: "1–14 Oct · no next sprint · Past Team",
              done: 1,
              inProgress: 0,
              total: 1,
              collapsed: true,
            }),
          ),
        ),
        column(
          "primitives",
          div(
            { display: "flex", flexDirection: "column", gap: 10 },
            c("Button", { variant: "primary", block: true }, "Primary"),
            c("Button", { variant: "secondary", block: true }, "Secondary"),
            div(
              { display: "flex", gap: 8, alignItems: "center" },
              c("Avatar", { name: "You" }),
              c("Avatar", { name: "User 2" }),
              c("Avatar", {}),
              c("Badge", { tone: "accent" }, "5 days left"),
              c("Badge", { tone: "count" }, "3"),
            ),
            div({}, c("Tooltip", {}, "Product Backlog Item 24 · Committed")),
          ),
        ),
      ),
    });
    y += h + 120;
  }

  y += 240;
  notes["row-motion"] = {
    x: 0,
    y: y - 240,
    text: "Motion (loops here; once in the view, none with reduced motion)",
    kind: "title1",
    maxW: 1700,
  };
  const [w, h] = [1050, 520];
  for (const [i, theme] of (["dark", "light"] as const).entries()) {
    const text = (t: string) =>
      div({ font: "400 12px/16px var(--font-sans)", color: "var(--fg-muted)" }, t);
    const motionCol = (title: string, body: Node, explain: string) =>
      div(
        { display: "flex", flexDirection: "column", gap: 8, width: 300 },
        caption(title),
        div(
          { border: "1px solid var(--hairline)", borderRadius: 8, overflow: "hidden" },
          c("SidebarView", {}, body),
        ),
        text(explain),
      );
    const plain = (x: Card, state: Card["state"], changed = false) => ({
      ...cardProps({ ...x, state, ...(changed ? { changed: true } : {}) }),
      card: { ...x.card!, state: state.name, category: state.category },
      level: 3,
    });
    boards.push({
      file: `motion-${theme}.dc.html`,
      title: `Motion · ${theme}`,
      w,
      h,
      x: i * (w + 80),
      y,
      root: c(
        "Theme",
        { theme },
        div(
          { padding: 24, display: "flex", gap: 24, alignItems: "flex-start" },
          motionCol(
            "state changed by a refresh",
            tree(
              c("MotionDemo", {
                kind: "stateChange",
                before: plain(scrum.cards[1]!, NEW),
                after: plain(scrum.cards[1]!, COMMITTED, true),
              }),
            ),
            "The card flashes the accent tint once (600 ms) and the changed dot pops in. In the view only a real change animates.",
          ),
          motionCol(
            "left the sprint",
            tree(
              card(scrum.cards[2]!, {}),
              c("MotionDemo", { kind: "leave" }, card(scrum.cards[3]!, {})),
              card(scrum.cards[4]!, {}),
            ),
            "The card fades and slides 8 px right (180 ms), then the list closes the gap (160 ms).",
          ),
          motionCol(
            "arrived in the sprint",
            tree(c("MotionDemo", { kind: "arrive" }, card(SCRUM.groups[1]!.cards[0]!, {}))),
            "The new card fades in from 4 px above; cards below slide down. A re-posted model with nothing new never animates.",
          ),
        ),
      ),
    });
  }

  notes.about = {
    x: 1260,
    y: -240,
    w: 380,
    text: "Every component on these boards is mounted from Boards UI (one copy, the extension's own code); boards hold only layout and data. Recorded data of the test organization (Saturday 14 Nov 2026); “You” is the signed-in user, “User 2” a placeholder. Effort values and the blue “changed” dots are illustrative. Grey around the sidebars is not part of the design.",
  };
  notes["explorations-about"] = {
    page: "explorations",
    x: 0,
    y: 0,
    w: 420,
    text: "Explorations: draft boards in plain, editable markup. Once an idea is agreed, it goes into the component's source and both artifacts are republished; the draft is then deleted. Boards outside this page only mount components.",
  };
  return { boards, notes };
}
