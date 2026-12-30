// The design tokens of Boards UI: the one source for
// - the design system's tokens.json (hex values of the four default VS Code themes, for previews),
// - the theme classes the previews and the canvas use (`themeCss`),
// - the webview's src/webview/tokens.css (`webviewTokensCss`), which reads the user's real theme.
//
// Base colours map to one VS Code theme variable each. Layered colours (card surface, hover,
// hairlines, soft tints) mix two base colours: `color-mix(in oklab, A, B p%)` in the webview, so
// they follow any theme. High contrast themes replace the mixes with the background or the outline.

export const NAME = "Boards UI";
export const NAMESPACE = "BoardsUI";

export const THEMES = [
  { id: "dark", name: "Dark" },
  { id: "light", name: "Light" },
  { id: "hc-dark", name: "High contrast dark" },
  { id: "hc-light", name: "High contrast light" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

const HC: readonly ThemeId[] = ["hc-dark", "hc-light"];

interface Base {
  name: string;
  variable: string;
  values: Record<ThemeId, string | null>;
  usage: string;
  /** Webview only: a fixed value in light themes (a legible text colour the theme does not give). */
  webviewLight?: string;
}

// prettier-ignore
export const BASE: Base[] = [
  { name: "bg", variable: "--vscode-sideBar-background", values: { dark: "#181818", light: "#f8f8f8", "hc-dark": "#000000", "hc-light": "#ffffff" }, usage: "The view background." },
  { name: "page", variable: "--vscode-sideBar-background", values: { dark: "#181818", light: "#f8f8f8", "hc-dark": "#000000", "hc-light": "#ffffff" }, usage: "The page behind the components: html/body and sticky page surfaces. Sidebar: its background; the panels (timeline, details) override it with --vscode-editor-background." },
  { name: "panel", variable: "--vscode-editor-background", values: { dark: "#1f1f1f", light: "#ffffff", "hc-dark": "#000000", "hc-light": "#ffffff" }, usage: "The background of the panels (timeline, planner, details); popovers, menus and hover cards use it everywhere, the sidebar included." },
  { name: "scrollbar", variable: "--vscode-scrollbarSlider-background", values: { dark: "rgba(121, 121, 121, 0.4)", light: "rgba(100, 100, 100, 0.4)", "hc-dark": null, "hc-light": null }, usage: "The sidebar's overlay scrollbar thumb (022 FR-016)." },
  { name: "scrollbar-hover", variable: "--vscode-scrollbarSlider-hoverBackground", values: { dark: "rgba(100, 100, 100, 0.7)", light: "rgba(100, 100, 100, 0.7)", "hc-dark": null, "hc-light": null }, usage: "The overlay scrollbar thumb under the pointer." },
  { name: "scrollbar-active", variable: "--vscode-scrollbarSlider-activeBackground", values: { dark: "rgba(191, 191, 191, 0.4)", light: "rgba(0, 0, 0, 0.6)", "hc-dark": null, "hc-light": null }, usage: "The overlay scrollbar thumb while dragged." },
  { name: "fg", variable: "--vscode-foreground", values: { dark: "#cccccc", light: "#3b3b3b", "hc-dark": "#ffffff", "hc-light": "#292929" }, usage: "Titles and all text to read." },
  { name: "fg-muted", variable: "--vscode-descriptionForeground", values: { dark: "#9d9d9d", light: "#616161", "hc-dark": "#ffffff", "hc-light": "#292929" }, usage: "Ids, meta lines, breadcrumbs, assignees, captions." },
  { name: "accent", variable: "--vscode-button-background", values: { dark: "#0078d4", light: "#005fb8", "hc-dark": "#000000", "hc-light": "#0f4a85" }, usage: "Primary buttons, the days-left badge, selection, the changed dot." },
  { name: "accent-fg", variable: "--vscode-button-foreground", values: { dark: "#ffffff", light: "#ffffff", "hc-dark": "#ffffff", "hc-light": "#ffffff" }, usage: "Text on accent fills." },
  { name: "ring", variable: "--vscode-focusBorder", values: { dark: "#0078d4", light: "#005fb8", "hc-dark": "#f38518", "hc-light": "#006bbd" }, usage: "Keyboard focus ring (2 px)." },
  { name: "link", variable: "--vscode-textLink-foreground", values: { dark: "#4daafc", light: "#005fb8", "hc-dark": "#21a6ff", "hc-light": "#0f4a85" }, usage: "Links: #ids in chips, Retry." },
  { name: "warning", variable: "--vscode-editorWarning-foreground", values: { dark: "#cca700", light: "#bf8803", "hc-dark": "#ffd370", "hc-light": "#895503" }, usage: "Glyph of the waiting chip and badge, the throttled banner." },
  { name: "warning-fg", variable: "--warning", webviewLight: "#8a6200", values: { dark: "#cca700", light: "#8a6200", "hc-dark": "#ffd370", "hc-light": "#895503" }, usage: "Warning text on the page background (late, over capacity): the warning glyph colour in dark, a darker amber in light for 4.5:1." },
  { name: "danger", variable: "--vscode-errorForeground", values: { dark: "#f85149", light: "#c72e0f", "hc-dark": "#f48771", "hc-light": "#b5200d" }, usage: "Glyph of error view states." },
  { name: "success", variable: "--vscode-charts-green", values: { dark: "#89d185", light: "#388a34", "hc-dark": "#89d185", "hc-light": "#388a34" }, usage: "Done part of progress bars, the done check." },
  { name: "success-fg", variable: "--vscode-editor-background", webviewLight: "#000000", values: { dark: "#1f1f1f", light: "#000000", "hc-dark": "#000000", "hc-light": "#000000" }, usage: "Text and icons on success fills (the solid Completed and merged RefBadge): 4.5:1 or more on success." },
  { name: "in-flight", variable: "--vscode-charts-blue", values: { dark: "#3794ff", light: "#1a85ff", "hc-dark": "#21a6ff", "hc-light": "#0f4a85" }, usage: "A fresh review clock, the bar of work in flight." },
  { name: "worktree", variable: "--vscode-charts-purple", values: { dark: "#b180d7", light: "#652d90", "hc-dark": "#b180d7", "hc-light": "#652d90" }, usage: "A branch checked out in another worktree (the old purple worktree icon)." },
  { name: "gold", variable: "--vscode-charts-yellow", values: { dark: "#cca700", light: "#bf8803", "hc-dark": "#cca700", "hc-light": "#cca700" }, usage: "An excellent coverage level (the old --yellow)." },
  { name: "outline", variable: "--vscode-contrastBorder", values: { dark: null, light: null, "hc-dark": "#6fc3df", "hc-light": "#0f4a85" }, usage: "High contrast only: the outline that replaces fills and shadows." },
];

interface Layer {
  name: string;
  under: string;
  over: string;
  percent: number;
  /** What a high contrast theme uses instead of the mix: a base token. */
  hc: string;
  usage: string;
}

// prettier-ignore
export const LAYERS: Layer[] = [
  { name: "raised", under: "bg", over: "fg", percent: 4, hc: "bg", usage: "Card surface." },
  { name: "raised-hover", under: "bg", over: "fg", percent: 7, hc: "bg", usage: "Card under the pointer." },
  { name: "sunken", under: "bg", over: "fg", percent: 2, hc: "bg", usage: "Task area inside a card, chips." },
  { name: "hairline", under: "bg", over: "fg", percent: 10, hc: "outline", usage: "1 px borders of cards, chips and dividers." },
  { name: "hairline-strong", under: "bg", over: "fg", percent: 18, hc: "outline", usage: "Borders of buttons and inputs; card border on hover." },
  { name: "fg-subtle", under: "bg", over: "fg", percent: 45, hc: "fg", usage: "Separators and decorative glyphs only, never text to read." },
  { name: "accent-soft", under: "bg", over: "accent", percent: 16, hc: "bg", usage: "Selected card fill, accent badges." },
  { name: "accent-line", under: "bg", over: "accent", percent: 55, hc: "ring", usage: "Selected card border." },
  { name: "warning-soft", under: "bg", over: "warning", percent: 14, hc: "bg", usage: "Waiting chip, throttled banner fill." },
  { name: "info-soft", under: "bg", over: "link", percent: 14, hc: "bg", usage: "Stale banner, not-on-board chip." },
  { name: "success-soft", under: "bg", over: "success", percent: 14, hc: "bg", usage: "Done part of the sprint progress track." },
  { name: "track", under: "bg", over: "fg", percent: 12, hc: "bg", usage: "Empty part of progress bars, effort pill." },
  { name: "station-idle", under: "bg", over: "fg", percent: 35, hc: "fg", usage: "Not-reached bars of a track (visible on the card surface)." },
];

// prettier-ignore
export const SPACING = [
  { name: "space-0.5", value: "2px", usage: "Inside chips: glyph to text." },
  { name: "space-1", value: "4px", usage: "Between chips; icon to text." },
  { name: "space-1.5", value: "6px", usage: "Between the lines of a card." },
  { name: "space-2", value: "8px", usage: "Side padding of rows." },
  { name: "space-3", value: "12px", usage: "Card padding (sides)." },
  { name: "space-4", value: "16px", usage: "View side padding; banner padding." },
  { name: "space-6", value: "24px", usage: "View state padding." },
  { name: "panel-pad", value: "var(--space-4)", usage: "Padding of a panel (8 in the sidebar: SidebarView sets it)." },
  { name: "overlay", value: "320px", usage: "Width of a popover or options panel (tooltip, pickers, options, change log); clamp it with min(…, calc(100vw - …))." },
  { name: "dialog", value: "520px", usage: "Width of a dialog (confirm, days off, move, sync, capacity settings)." },
  { name: "dialog-wide", value: "640px", usage: "Width of a dialog with two columns (move to another release); clamp it like dialog." },
  { name: "sheet", value: "760px", usage: "Width of a legend sheet." },
  { name: "menu-min", value: "200px", usage: "Minimum width of a menu." },
  { name: "bar-h", value: "36px", usage: "Minimum height of a footer bar." },
  { name: "measure", value: "220px", usage: "Max width of one line of truncated text (breadcrumb, release name, queue, view state)." },
  { name: "section-gap", value: "var(--space-4)", usage: "Between sections, lanes and page blocks (8 in the sidebar)." },
  { name: "row-gap", value: "var(--space-1\\.5)", usage: "Between the cards of one list." },
  { name: "row", value: "28px", usage: "Task row and closed row height." },
  { name: "control", value: "28px", usage: "Button height." },
  { name: "ring-width", value: "1.5px", usage: "Avatar separation line; the ring of a photo; the dashed drop highlight of the boards." },
  { name: "avatar-xs", value: "16px", usage: "Avatar in compact timeline rows." },
  { name: "avatar-sm", value: "20px", usage: "Avatar in lines of text, the axis strip, the timeline." },
  { name: "avatar-md", value: "22px", usage: "Avatar on cards, the person section, the people picker." },
  { name: "avatar-lg", value: "44px", usage: "Avatar in the person card." },
  { name: "tasks-bar-width", value: "56px", usage: "Tasks bar of a work item card." },
  { name: "tasks-bar-height", value: "4px", usage: "Tasks bar of a work item card." },
  { name: "signals-line", value: "14px", usage: "Compact card signals line (min height)." },
];

// prettier-ignore
export const RADIUS = [
  { name: "radius-2xs", value: "2px", usage: "Marks, highlights, small swatches." },
  { name: "radius-xs", value: "4px", usage: "Chips, type tiles." },
  { name: "radius-sm", value: "6px", usage: "Buttons, task rows, closed row." },
  { name: "radius-md", value: "8px", usage: "Cards." },
  { name: "radius-lg", value: "12px", usage: "Banners, view state panels." },
  { name: "radius-full", value: "999px", usage: "Avatars, pills, progress bars." },
];

/** The default team palette (TeamBadge): dark and light only, hc themes take the matching one. */
// prettier-ignore
export const TEAM_PALETTE: { name: string; values: { dark: string; light: string }; usage: string }[] = [
  { name: "team-0", values: { dark: "#5c99d6", light: "#2966a3" }, usage: "Team badge colour 0 (blue)." },
  { name: "team-1", values: { dark: "#5cd699", light: "#29a366" }, usage: "Team badge colour 1 (green)." },
  { name: "team-2", values: { dark: "#d6a35c", light: "#a37029" }, usage: "Team badge colour 2 (amber)." },
  { name: "team-3", values: { dark: "#ad5cd6", light: "#7a29a3" }, usage: "Team badge colour 3 (purple)." },
  { name: "team-4", values: { dark: "#d65c85", light: "#a32952" }, usage: "Team badge colour 4 (pink)." },
  { name: "team-5", values: { dark: "#99d65c", light: "#66a329" }, usage: "Team badge colour 5 (lime)." },
  { name: "team-6", values: { dark: "#d65c5c", light: "#a32929" }, usage: "Team badge colour 6 (red)." },
  { name: "team-7", values: { dark: "#33cccc", light: "#218383" }, usage: "Team badge colour 7 (teal)." },
  { name: "team-8", values: { dark: "#857cde", light: "#4339ac" }, usage: "Team badge colour 8 (indigo)." },
  { name: "team-9", values: { dark: "#d65cc2", light: "#9b2788" }, usage: "Team badge colour 9 (magenta)." },
  { name: "team-10", values: { dark: "#d1c647", light: "#837a21" }, usage: "Team badge colour 10 (olive)." },
  { name: "team-11", values: { dark: "#a8c7e6", light: "#194066" }, usage: "Team badge colour 11 (pale/deep blue)." },
  { name: "team-12", values: { dark: "#9fdfbf", light: "#165a38" }, usage: "Team badge colour 12 (pale/deep green)." },
  { name: "team-13", values: { dark: "#e9cda5", light: "#664619" }, usage: "Team badge colour 13 (pale/deep amber)." },
  { name: "team-14", values: { dark: "#d5b3e6", light: "#53246b" }, usage: "Team badge colour 14 (pale/deep purple)." },
  { name: "team-15", values: { dark: "#ebadc2", light: "#721d39" }, usage: "Team badge colour 15 (pale/deep pink)." },
];

/** Activity colours (045/FR-005), apart from the team palette: dark and light only. */
// prettier-ignore
export const ACTIVITY_PALETTE: { name: string; values: { dark: string; light: string }; usage: string }[] = [
  { name: "activity-1", values: { dark: "#80c6c5", light: "#006c6c" }, usage: "Activity colour 1 (nth activity of the process list)." },
  { name: "activity-2", values: { dark: "#deaa93", light: "#854d33" }, usage: "Activity colour 2 (nth activity of the process list)." },
  { name: "activity-3", values: { dark: "#96bbe3", light: "#35618c" }, usage: "Activity colour 3 (nth activity of the process list)." },
  { name: "activity-4", values: { dark: "#a4c295", light: "#486836" }, usage: "Activity colour 4 (nth activity of the process list)." },
  { name: "activity-5", values: { dark: "#d2a8cd", light: "#784b74" }, usage: "Activity colour 5 (nth activity of the process list)." },
  { name: "activity-6", values: { dark: "#cfb384", light: "#77581c" }, usage: "Activity colour 6 (nth activity of the process list)." },
  { name: "activity-7", values: { dark: "#b2b2e3", light: "#59568c" }, usage: "Activity colour 7 (nth activity of the process list)." },
  { name: "activity-8", values: { dark: "#8dc6ac", light: "#236d51" }, usage: "Activity colour 8 (nth activity of the process list)." },
  { name: "activity-9", values: { dark: "#e1a6a9", light: "#87484e" }, usage: "Activity colour 9 (nth activity of the process list)." },
  { name: "activity-10", values: { dark: "#beba86", light: "#65601f" }, usage: "Activity colour 10 (nth activity of the process list)." },
  { name: "activity-fg", values: { dark: "#141414", light: "#ffffff" }, usage: "Label on an activity colour." },
];

type Kind = "dark" | "light" | "hc";
// prettier-ignore
export const SHADOWS: { name: string; values: Record<Kind, string>; usage: string }[] = [
  { name: "shadow-card", values: { dark: "0 1px 2px rgba(0,0,0,0.35)", light: "0 1px 2px rgba(15,23,42,0.06)", hc: "none" }, usage: "Resting card: barely lifted." },
  { name: "shadow-hover", values: { dark: "0 4px 14px -4px rgba(0,0,0,0.55)", light: "0 4px 14px -6px rgba(15,23,42,0.18)", hc: "none" }, usage: "Card under the pointer." },
  { name: "shadow-pop", values: { dark: "0 0 16px rgba(0,0,0,0.5), 0 12px 32px -8px rgba(0,0,0,0.6)", light: "0 12px 32px -10px rgba(15,23,42,0.25)", hc: "none" }, usage: "Tooltips and popovers." },
];

export const FAMILIES = {
  sans: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  display: '"Space Grotesk", "IBM Plex Sans", system-ui, sans-serif',
  mono: '"IBM Plex Mono", "SF Mono", Menlo, Consolas, ui-monospace, monospace',
};

// prettier-ignore
export const TYPE = [
  { group: "Text", family: "sans", name: "group", size: "13px", line: "18px", weight: 600, tracking: "-0.01em", usage: "Sprint name." },
  { group: "Text", family: "sans", name: "title", size: "13px", line: "18px", weight: 500, tracking: "-0.005em", usage: "Card title." },
  { group: "Text", family: "sans", name: "body", size: "13px", line: "18px", weight: 400, tracking: "-0.005em", usage: "Task titles, view state text." },
  { group: "Text", family: "sans", name: "meta", size: "12px", line: "16px", weight: 400, tracking: "0", usage: "Meta line, banner text." },
  { group: "Text", family: "sans", name: "caption", size: "11px", line: "14px", weight: 500, tracking: "0.01em", usage: "Chips, badges, section headers, counts." },
  { group: "Text", family: "display", name: "page", size: "20px", line: "26px", weight: 600, tracking: "-0.015em", usage: "Panel title (Details header)." },
  { group: "Text", family: "sans", name: "badge", size: "10.5px", line: "14px", weight: 500, tracking: "0.01em", usage: "Badges and chips." },
  { group: "Text", family: "sans", name: "badge-sm", size: "10px", line: "12px", weight: 500, tracking: "0.02em", usage: "Axis ticks, PlanBadge, lane flags, avatar initials, small badges." },
  { group: "Text", family: "sans", name: "heading", size: "15px", line: "20px", weight: 600, tracking: "-0.015em", usage: "View state title." },
  { group: "Data", family: "mono", name: "id", size: "11px", line: "14px", weight: 500, tracking: "0", usage: "Work item ids (#24)." },
];

// ---------------------------------------------------------------- values per theme

function rgb(hex: string): number[] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
}

/** `a` with `p`% of `b`, in sRGB (the webview mixes in oklab; close enough for previews). */
export function mix(a: string, b: string, p: number): string {
  const [ra, rb] = [rgb(a), rgb(b)];
  return `#${ra
    .map((x, i) =>
      Math.round(x + ((rb[i] ?? x) - x) * (p / 100))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function base(name: string, theme: ThemeId): string {
  const b = BASE.find((x) => x.name === name);
  return b?.values[theme] ?? "#00000000";
}

export function colorValue(name: string, theme: ThemeId): string {
  const layer = LAYERS.find((l) => l.name === name);
  if (!layer) return base(name, theme);
  if (HC.includes(theme)) return base(layer.hc, theme);
  return mix(base(layer.under, theme), base(layer.over, theme), layer.percent);
}

const kindOf = (t: ThemeId): Kind => (HC.includes(t) ? "hc" : t === "light" ? "light" : "dark");

// ---------------------------------------------------------------- outputs

/** Theme classes with the default themes' values: previews, the canvas, local renders. */
export function themeCss(): string {
  const names = [...BASE.map((b) => b.name), ...LAYERS.map((l) => l.name)];
  const blocks = THEMES.map(({ id }) => {
    const colors = names.map((n) => `--${n}:${colorValue(n, id)};`).join("");
    const shadows = SHADOWS.map((s) => `--${s.name}:${s.values[kindOf(id)]};`).join("");
    const scheme = id.includes("light") ? "light" : "dark";
    const team = [...TEAM_PALETTE, ...ACTIVITY_PALETTE]
      .map((t) => `--${t.name}:${t.values[scheme]};`)
      .join("");
    const contrast = HC.includes(id) ? "high" : "normal";
    return `.bu-theme-${id}{${colors}${shadows}${team}color-scheme:${scheme};--contrast:${contrast}}`;
  });
  return [...blocks, `:root{${constantsCss()}}`].join("\n");
}

function constantsCss(): string {
  // A dot is not valid in a CSS name unless escaped (`--space-0\\.5`).
  const sizes = [...SPACING, ...RADIUS]
    .map((t) => `--${t.name.replaceAll(".", "\\.")}:${t.value};`)
    .join("");
  const fams = Object.entries(FAMILIES)
    .map(([k, v]) => `--font-${k}:${v};`)
    .join("");
  const text = TYPE.map(
    (t) => `--text-${t.name}-size:${t.size};--text-${t.name}-line:${t.line};`,
  ).join("");
  return sizes + fams + text;
}

/** The webview's tokens.css: the same names over the user's real VS Code theme. */
export function webviewTokensCss(): string {
  const baseDecl = BASE.map(
    (b) => `  --${b.name}: var(${b.variable}${b.name === "outline" ? ", transparent" : ""});`,
  );
  const layerDecl = LAYERS.map(
    (l) => `  --${l.name}: color-mix(in oklab, var(--${l.under}), var(--${l.over}) ${l.percent}%);`,
  );
  const shadow = (k: Kind) => SHADOWS.map((s) => `  --${s.name}: ${s.values[k]};`).join("\n");
  const hcLayers = LAYERS.map((l) => `  --${l.name}: var(--${l.hc});`).join("\n");
  return [
    "/* Boards UI tokens over the VS Code theme. GENERATED from design/tokens.ts: do not edit. */",
    ":root {",
    ...baseDecl,
    ...layerDecl,
    ...[...TEAM_PALETTE, ...ACTIVITY_PALETTE].map((t) => `  --${t.name}: ${t.values.dark};`),
    ...constantsCss()
      .split(";")
      .filter(Boolean)
      .map((d) => `  ${d.replace(":", ": ")};`),
    "}",
    `body.vscode-dark {\n${shadow("dark")}\n}`,
    `body.vscode-light, body.vscode-high-contrast-light {\n${[...TEAM_PALETTE, ...ACTIVITY_PALETTE].map((t) => `  --${t.name}: ${t.values.light};`).join("\n")}\n}`,
    `body.vscode-light {\n${shadow("light")}\n${BASE.filter((b) => b.webviewLight)
      .map((b) => `  --${b.name}: ${b.webviewLight};`)
      .join("\n")}\n}`,
    `body.vscode-high-contrast, body.vscode-high-contrast-light {\n${shadow("hc")}\n${hcLayers}\n  --contrast: high;\n}`,
    "",
  ].join("\n");
}

/**
 * The webview's tailwind-theme.css: our tokens as Tailwind v4's theme (057 FR-018, FR-019) and the
 * colour names baby-ui's source reads (`--background`, `--primary`, `--field`…), set from our tokens.
 * Tailwind's own palette, sizes and radii are cleared first, so only our scale exists.
 */
export function tailwindThemeCss(): string {
  const cssName = (n: string) => n.replaceAll(".", "\\.");
  const own = [...BASE.map((b) => b.name), ...LAYERS.map((l) => l.name)];
  // Our own names that baby-ui also uses, with another meaning or already mapped below.
  const taken = new Set(["accent", "ring", "track", "warning", "success"]);
  const ownColors = own.filter((n) => !taken.has(n)).map((n) => `  --color-${n}: var(--${n});`);
  const text = TYPE.flatMap((t) => [
    `  --text-${t.name}: ${t.size};`,
    `  --text-${t.name}--line-height: ${t.line};`,
    `  --text-${t.name}--letter-spacing: ${t.tracking};`,
  ]);
  // baby-ui's size names, on our steps (its xs to base are used by the controls).
  const steps: [string, string][] = [
    ["2xs", "caption"],
    ["xs", "meta"],
    ["sm", "body"],
    ["md", "body"],
    ["base", "heading"],
    ["lg", "heading"],
  ];
  const baby = steps.flatMap(([n, t]) => [
    `  --text-${n}: ${TYPE.find((x) => x.name === t)?.size};`,
    `  --text-${n}--line-height: ${TYPE.find((x) => x.name === t)?.line};`,
  ]);
  const radii = RADIUS.map((r) => `  --${r.name}: ${r.value};`);
  const babyColors: [string, string][] = [
    ["background", "var(--bg)"],
    ["foreground", "var(--fg)"],
    ["card", "var(--raised)"],
    ["card-foreground", "var(--fg)"],
    ["popover", "var(--panel)"],
    ["popover-foreground", "var(--fg)"],
    ["surface", "var(--raised)"],
    ["muted", "var(--sunken)"],
    ["muted-foreground", "var(--fg-muted)"],
    ["primary", "var(--accent)"],
    ["primary-foreground", "var(--accent-fg)"],
    ["secondary", "var(--raised-hover)"],
    ["secondary-foreground", "var(--fg)"],
    ["ui-accent", "var(--raised-hover)"],
    ["accent-foreground", "var(--fg)"],
    ["destructive", "var(--danger)"],
    ["destructive-foreground", "var(--accent-fg)"],
    ["success-foreground", "var(--success-fg)"],
    ["warning-foreground", "var(--success-fg)"],
    ["info", "var(--in-flight)"],
    ["info-foreground", "var(--accent-fg)"],
    ["border", "var(--hairline)"],
    ["border-strong", "var(--hairline-strong)"],
    ["input", "var(--hairline-strong)"],
    ["segment", "var(--raised-hover)"],
    ["field", "var(--raised-hover)"],
    ["field-edge", "var(--hairline-strong)"],
    ["field-edge-hover", "var(--fg-subtle)"],
    ["field-lift", "0 0 0 0 transparent"],
    ["surface-shadow", "var(--shadow-card)"],
    ["button-shadow", "var(--shadow-card)"],
    ["overlay-shadow", "var(--shadow-pop)"],
    ["thumb-shadow", "var(--shadow-card)"],
  ];
  const babyMap = [
    "background",
    "foreground",
    "card",
    "card-foreground",
    "popover",
    "popover-foreground",
    "muted",
    "muted-foreground",
    "primary",
    "primary-foreground",
    "secondary",
    "secondary-foreground",
    "accent-foreground",
    "destructive",
    "destructive-foreground",
    "success",
    "success-foreground",
    "warning",
    "warning-foreground",
    "info",
    "info-foreground",
    "border",
    "border-strong",
    "input",
    "ring",
    "track",
  ].map((n) => `  --color-${n}: var(--${n});`);
  const themes = THEMES.map(({ id }) => `.bu-theme-${id}`).join(", ");
  return [
    "/* Boards UI tokens as Tailwind v4's theme. GENERATED from design/tokens.ts: do not edit. */",
    "@theme {",
    "  --color-*: initial;",
    "  --text-*: initial;",
    "  --radius-*: initial;",
    "  --shadow-*: initial;",
    "  --spacing: 4px;",
    ...text,
    ...baby,
    ...radii,
    "  --radius-xl: 16px;",
    "  --radius-2xl: 20px;",
    "  --radius-3xl: 24px;",
    ...Object.entries(FAMILIES).map(([k, v]) => `  --font-${k}: ${v};`),
    "  --font-heading: var(--font-display);",
    "  --color-white: #ffffff;",
    "  --color-black: #000000;",
    "}",
    "",
    "@theme inline {",
    ...ownColors,
    ...babyMap,
    "  --color-accent: var(--ui-accent);",
    "  --color-brand: var(--accent);",
    ...SHADOWS.map((s) => `  --${cssName(s.name)}: var(--${s.name});`),
    "  --shadow-xs: var(--shadow-card);",
    "  --shadow-sm: var(--shadow-card);",
    "  --shadow-md: var(--shadow-hover);",
    "  --shadow-lg: var(--shadow-pop);",
    "  --shadow-xl: var(--shadow-pop);",
    "}",
    "",
    "/* baby-ui's colour names, from our tokens: on the page body (the webview) and on the theme",
    "   classes (Storybook), where our tokens and their per-theme overrides can be seen. */",
    `body, ${themes} {`,
    ...babyColors.map(([n, v]) => `  --${n}: ${v};`),
    "  --radius: var(--radius-md);",
    "}",
    "",
  ].join("\n");
}

/** The design system's tokens.json (lists, as the Design System type reads them). */
export function tokensJson(): unknown {
  const colors = [
    ...BASE.map((b) => ({
      name: b.name,
      value: Object.fromEntries(THEMES.map(({ id }) => [id, colorValue(b.name, id)])),
      usage: `${b.usage} In code: var(${b.variable}).`,
    })),
    ...LAYERS.map((l) => ({
      name: l.name,
      value: Object.fromEntries(THEMES.map(({ id }) => [id, colorValue(l.name, id)])),
      usage: `${l.usage} In code: color-mix(in oklab, ${l.under} + ${l.percent}% ${l.over}); high contrast: ${l.hc}.`,
    })),
  ];
  return {
    name: NAME,
    version: 3,
    meta: {
      source:
        "design/tokens.ts in the extension's repository; colours follow the user's VS Code theme (see README).",
    },
    color: { themes: THEMES, tokens: colors },
    type: {
      fonts: [],
      families: FAMILIES,
      groups: ["Text", "Data"].map((g) => ({
        name: g,
        family: g === "Text" ? "sans" : "mono",
        styles: TYPE.filter((t) => t.group === g).map((t) => ({
          name: t.name,
          fontSize: t.size,
          lineHeight: t.line,
          fontWeight: t.weight,
          letterSpacing: t.tracking,
          usage: t.usage,
        })),
      })),
    },
    spacing: { tokens: SPACING },
    radius: { tokens: RADIUS },
    shadow: {
      tokens: SHADOWS.map((s) => ({
        name: s.name,
        value: {
          dark: s.values.dark,
          light: s.values.light,
          "hc-dark": "none",
          "hc-light": "none",
        },
        usage: s.usage,
      })),
    },
  };
}
