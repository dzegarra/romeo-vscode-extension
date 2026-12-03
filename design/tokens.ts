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
  /** Webview only: dark and light themes use `values` as given (the old palette), not the theme's variable. */
  palette?: boolean;
}

// prettier-ignore
export const BASE: Base[] = [
  { name: "bg", variable: "--vscode-sideBar-background", palette: true, values: { dark: "#000000", light: "#ffffff", "hc-dark": "#000000", "hc-light": "#ffffff" }, usage: "The view background." },
  { name: "page", variable: "--vscode-sideBar-background", values: { dark: "#000000", light: "#ffffff", "hc-dark": "#000000", "hc-light": "#ffffff" }, usage: "The page behind the components: html/body and sticky page surfaces. Sidebar: its background; the panels (timeline, details) override it with --vscode-editor-background." },
  { name: "scrollbar", variable: "--vscode-scrollbarSlider-background", values: { dark: "rgba(121, 121, 121, 0.4)", light: "rgba(100, 100, 100, 0.4)", "hc-dark": null, "hc-light": null }, usage: "The sidebar's overlay scrollbar thumb (022 FR-016)." },
  { name: "scrollbar-hover", variable: "--vscode-scrollbarSlider-hoverBackground", values: { dark: "rgba(100, 100, 100, 0.7)", light: "rgba(100, 100, 100, 0.7)", "hc-dark": null, "hc-light": null }, usage: "The overlay scrollbar thumb under the pointer." },
  { name: "scrollbar-active", variable: "--vscode-scrollbarSlider-activeBackground", values: { dark: "rgba(191, 191, 191, 0.4)", light: "rgba(0, 0, 0, 0.6)", "hc-dark": null, "hc-light": null }, usage: "The overlay scrollbar thumb while dragged." },
  { name: "fg", variable: "--vscode-foreground", palette: true, values: { dark: "#e8ebf1", light: "#12161c", "hc-dark": "#ffffff", "hc-light": "#292929" }, usage: "Titles and all text to read." },
  { name: "fg-muted", variable: "--vscode-descriptionForeground", palette: true, values: { dark: "#a3adbb", light: "#4a5463", "hc-dark": "#ffffff", "hc-light": "#292929" }, usage: "Ids, meta lines, breadcrumbs, assignees, captions." },
  { name: "accent", variable: "--vscode-button-background", palette: true, values: { dark: "#5aa2ff", light: "#1f6fe0", "hc-dark": "#000000", "hc-light": "#0f4a85" }, usage: "Primary buttons, the days-left badge, selection, the changed dot." },
  { name: "accent-fg", variable: "--vscode-button-foreground", palette: true, values: { dark: "#04101f", light: "#ffffff", "hc-dark": "#ffffff", "hc-light": "#ffffff" }, usage: "Text on accent fills." },
  { name: "ring", variable: "--vscode-focusBorder", palette: true, values: { dark: "#5aa2ff", light: "#1f6fe0", "hc-dark": "#f38518", "hc-light": "#006bbd" }, usage: "Keyboard focus ring (2 px)." },
  { name: "link", variable: "--vscode-textLink-foreground", palette: true, values: { dark: "#7db4ff", light: "#1f6fe0", "hc-dark": "#21a6ff", "hc-light": "#0f4a85" }, usage: "Links: #ids in chips, Retry." },
  { name: "warning", variable: "--vscode-editorWarning-foreground", palette: true, values: { dark: "#ffc266", light: "#8a5200", "hc-dark": "#ffd370", "hc-light": "#895503" }, usage: "Glyph of the waiting chip and badge, the throttled banner." },
  { name: "warning-fg", variable: "--warning", palette: true, values: { dark: "#ffc266", light: "#8a5200", "hc-dark": "#ffd370", "hc-light": "#895503" }, usage: "Warning text on the page background (late, over capacity): the warning glyph colour in dark, a darker amber in light for 4.5:1." },
  { name: "danger", variable: "--vscode-errorForeground", palette: true, values: { dark: "#ff8a84", light: "#a1231d", "hc-dark": "#f48771", "hc-light": "#b5200d" }, usage: "Glyph of error view states." },
  { name: "success", variable: "--vscode-charts-green", palette: true, values: { dark: "#3dd68c", light: "#12804c", "hc-dark": "#89d185", "hc-light": "#388a34" }, usage: "Done part of progress bars, the done check." },
  { name: "success-fg", variable: "--vscode-editor-background", webviewLight: "#000000", values: { dark: "#1f1f1f", light: "#000000", "hc-dark": "#000000", "hc-light": "#000000" }, usage: "Text and icons on success fills (the solid Completed and merged RefBadge): 4.5:1 or more on success." },
  { name: "in-flight", variable: "--vscode-charts-blue", palette: true, values: { dark: "#5aa2ff", light: "#1f6fe0", "hc-dark": "#21a6ff", "hc-light": "#0f4a85" }, usage: "A fresh review clock, the bar of work in flight." },
  { name: "worktree", variable: "--vscode-charts-purple", palette: true, values: { dark: "#c49be0", light: "#7a29a3", "hc-dark": "#b180d7", "hc-light": "#652d90" }, usage: "A branch checked out in another worktree (the old purple worktree icon)." },
  { name: "gold", variable: "--vscode-charts-yellow", palette: true, values: { dark: "#cca700", light: "#bf8803", "hc-dark": "#cca700", "hc-light": "#cca700" }, usage: "An excellent coverage level (the old --yellow)." },
  { name: "outline", variable: "--vscode-contrastBorder", values: { dark: null, light: null, "hc-dark": "#6fc3df", "hc-light": "#0f4a85" }, usage: "High contrast only: the outline that replaces fills and shadows." },
];

interface Layer {
  name: string;
  under: string;
  over: string;
  percent: number;
  /** What a high contrast theme uses instead of the mix: a base token. */
  hc: string;
  /** Webview only: the old palette's fixed value in dark and light themes, over the mix. */
  palette?: { dark: string; light: string };
  usage: string;
}

// prettier-ignore
export const LAYERS: Layer[] = [
  { name: "raised", under: "bg", over: "fg", percent: 4, hc: "bg", palette: { dark: "#11151b", light: "#f6f7f9" }, usage: "Card surface." },
  { name: "raised-hover", under: "bg", over: "fg", percent: 7, hc: "bg", palette: { dark: "#161c25", light: "#eef1f5" }, usage: "Card under the pointer." },
  { name: "sunken", under: "bg", over: "fg", percent: 2, hc: "bg", usage: "Task area inside a card, chips." },
  { name: "hairline", under: "bg", over: "fg", percent: 10, hc: "outline", palette: { dark: "#232a34", light: "#e2e6ec" }, usage: "1 px borders of cards, chips and dividers." },
  { name: "hairline-strong", under: "bg", over: "fg", percent: 18, hc: "outline", usage: "Borders of buttons and inputs; card border on hover." },
  { name: "fg-subtle", under: "bg", over: "fg", percent: 45, hc: "fg", usage: "Separators and decorative glyphs only, never text to read." },
  { name: "accent-soft", under: "bg", over: "accent", percent: 16, hc: "bg", usage: "Selected card fill, accent badges." },
  { name: "accent-line", under: "bg", over: "accent", percent: 55, hc: "ring", usage: "Selected card border." },
  { name: "warning-soft", under: "bg", over: "warning", percent: 14, hc: "bg", usage: "Waiting chip, throttled banner fill." },
  { name: "info-soft", under: "bg", over: "link", percent: 14, hc: "bg", usage: "Stale banner, not-on-board chip." },
  { name: "success-soft", under: "bg", over: "success", percent: 14, hc: "bg", usage: "Done part of the sprint progress track." },
  { name: "track", under: "bg", over: "fg", percent: 12, hc: "bg", usage: "Empty part of progress bars, effort pill." },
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
  { name: "row", value: "28px", usage: "Task row and closed row height." },
  { name: "control", value: "28px", usage: "Button height." },
  { name: "ring-width", value: "1.5px", usage: "Avatar separation line; the ring of a photo." },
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
];

type Kind = "dark" | "light" | "hc";
// prettier-ignore
export const SHADOWS: { name: string; values: Record<Kind, string>; usage: string }[] = [
  { name: "shadow-card", values: { dark: "0 1px 2px rgba(0,0,0,0.35)", light: "0 1px 2px rgba(15,23,42,0.06)", hc: "none" }, usage: "Resting card: barely lifted." },
  { name: "shadow-hover", values: { dark: "0 4px 14px -4px rgba(0,0,0,0.55)", light: "0 4px 14px -6px rgba(15,23,42,0.18)", hc: "none" }, usage: "Card under the pointer." },
  { name: "shadow-pop", values: { dark: "0 12px 32px -8px rgba(0,0,0,0.6)", light: "0 12px 32px -10px rgba(15,23,42,0.25)", hc: "none" }, usage: "Tooltips and popovers." },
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
    const team = TEAM_PALETTE.map((t) => `--${t.name}:${t.values[scheme]};`).join("");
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

/** The old palette: fixed values for dark and light, over the theme-read ones (high contrast keeps its own). */
function paletteDecl(kind: "dark" | "light"): string {
  return [
    ...BASE.filter((b) => b.palette).map((b) => `  --${b.name}: ${b.values[kind]};`),
    // Mixes declared on :root resolve against :root's theme colours, so they are declared again here.
    ...LAYERS.map((l) =>
      l.palette
        ? `  --${l.name}: ${l.palette[kind]};`
        : `  --${l.name}: color-mix(in oklab, var(--${l.under}), var(--${l.over}) ${l.percent}%);`,
    ),
  ].join("\n");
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
    ...TEAM_PALETTE.map((t) => `  --${t.name}: ${t.values.dark};`),
    ...constantsCss()
      .split(";")
      .filter(Boolean)
      .map((d) => `  ${d.replace(":", ": ")};`),
    "}",
    `body.vscode-dark:not([class*="vscode-high-contrast"]) {\n${paletteDecl("dark")}\n}`,
    `body.vscode-dark {\n${shadow("dark")}\n}`,
    `body.vscode-light, body.vscode-high-contrast-light {\n${TEAM_PALETTE.map((t) => `  --${t.name}: ${t.values.light};`).join("\n")}\n}`,
    `body.vscode-light:not([class*="vscode-high-contrast"]) {\n${paletteDecl("light")}\n}`,
    `body.vscode-light {\n${shadow("light")}\n${BASE.filter((b) => b.webviewLight)
      .map((b) => `  --${b.name}: ${b.webviewLight};`)
      .join("\n")}\n}`,
    `body.vscode-high-contrast, body.vscode-high-contrast-light {\n${shadow("hc")}\n${hcLayers}\n  --contrast: high;\n}`,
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
