// The Boards UI preview of a component, drawn from its stories (`<Name>.stories.tsx`, the only
// place a component's states are drawn): every story of the file, laid out as its
// `parameters.boardsUI` says. Storybook shows the same stories one by one.
//
// Only what the stories here use is applied: args, render, and the decorators of the file and of
// each story. The decorators of .storybook/preview.tsx (the theme) are not: the design system has
// its own theme switch.

import { createElement, Fragment, type CSSProperties, type ReactNode } from "react";

export interface BoardsUIParameters {
  /** How the stories sit on the page: in a row, in a column, or one after the other (stack). */
  layout?: "row" | "column" | "stack";
  gap?: number;
  padding?: number;
  width?: number;
  align?: CSSProperties["alignItems"];
  /** The file's decorators wrap each story (true) or all of them once (false, the default). */
  each?: boolean;
  /** On a story: left out of the Boards UI page (Storybook still shows it). */
  hide?: boolean;
}

type Args = Record<string, unknown>;
type StoryFn = () => ReactNode;
type Decorator = (story: StoryFn, context: { args: Args }) => ReactNode;

interface Annotations {
  args?: Args;
  render?: (args: Args, context: { args: Args }) => ReactNode;
  decorators?: Decorator | Decorator[];
  parameters?: { boardsUI?: BoardsUIParameters };
}
interface MetaLike extends Annotations {
  component?: (props: never) => ReactNode;
  title?: string;
}

const list = (d: Decorator | Decorator[] | undefined): Decorator[] =>
  d === undefined ? [] : Array.isArray(d) ? d : [d];

/** Storybook's order: the first decorator is the innermost. */
function decorate(inner: StoryFn, decorators: Decorator[], args: Args): StoryFn {
  return decorators.reduce<StoryFn>((story, d) => () => d(story, { args }), inner);
}

/** The stories of a module, in the given order (the file's), then any other. */
export function storiesOf(
  mod: Record<string, unknown>,
  order: readonly string[] = [],
): [string, Annotations][] {
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };
  return Object.entries(mod)
    .filter(
      (e): e is [string, Annotations] =>
        e[0] !== "default" && typeof e[1] === "object" && e[1] !== null,
    )
    .sort((a, b) => rank(a[0]) - rank(b[0]));
}

function renderStory(meta: MetaLike, story: Annotations, withMeta: boolean): ReactNode {
  const args = { ...meta.args, ...story.args };
  const render =
    story.render ??
    meta.render ??
    ((a: Args) => (meta.component ? createElement(meta.component as never, a as never) : null));
  const decorators = [...list(story.decorators), ...(withMeta ? list(meta.decorators) : [])];
  return decorate(() => render(args, { args }), decorators, args)();
}

/** The preview of one stories module (its default export is the meta). */
export function storyPreview(
  mod: Record<string, unknown>,
  order: readonly string[] = [],
): () => ReactNode {
  const meta = (mod["default"] ?? {}) as MetaLike;
  const p = meta.parameters?.boardsUI ?? {};
  const stories = storiesOf(mod, order).filter(([, s]) => !s.parameters?.boardsUI?.hide);
  const layout = p.layout ?? "column";
  return function Preview() {
    const items = stories.map(([name, s]) =>
      createElement(Fragment, { key: name }, renderStory(meta, s, p.each === true)),
    );
    const box: CSSProperties = {
      display: "flex",
      flexDirection: layout === "row" ? "row" : "column",
      flexWrap: layout === "row" ? "wrap" : "nowrap",
      alignItems: p.align ?? (layout === "row" ? "center" : "stretch"),
      gap: p.gap ?? 10,
      padding: p.padding ?? 12,
      ...(p.width === undefined ? {} : { width: p.width }),
    };
    const body =
      layout === "stack"
        ? createElement(Fragment, null, items)
        : createElement("div", { style: box }, items);
    if (p.each === true) return body;
    return decorate(() => body, list(meta.decorators), meta.args ?? {})();
  };
}
