import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Fragment, memo, useEffect, useRef, type CSSProperties, type RefObject } from "react";
import type { DrawnArrow, DrawnRelated, GoTo, Tag } from "../../../core/planner/arrows.ts";
import type { Box } from "../../../core/planner/routes.ts";
import styles from "./ArrowLayer.module.css";

export interface ArrowLayerProps {
  arrows: readonly DrawnArrow[];
  related: readonly DrawnRelated[];
  width: number;
  height: number;
  /** The pixels on screen (with a margin): only the arrows that touch it are drawn. All when left out. */
  clip?: { x0: number; x1: number; y0: number; y1: number };
  /** A click on the tag of a link: scroll to the other end. */
  onGoTo?: GoTo;
  /** The box is entirely on screen: the hover leaves a tag that leads there hidden. */
  inView?: (box: Box) => boolean;
  /** A fold is animating the boxes: the arrows wait. */
  hidden?: boolean;
  /** A click on an arrow, its count or its "#id · S124" label, when an end lies folded: unfold it. */
  onUnfold?: (unfold: NonNullable<DrawnArrow["unfold"]>) => void;
  /** The plan is unlocked: links take the right click (their menu, 034). Locked: clicks pass to the cards. */
  editing?: boolean;
  /**
   * A search or a badge is on: the tokens (`item:12`, `feat:3`, `epic:4`) of the lit matches. The arrows that name
   * none fade to a tenth (042/FR-009). Keep the set's identity while it does not change: the layer is memoized.
   */
  lit?: ReadonlySet<string>;
  /** How the arrows that name a lit match are drawn: as with no search (default), or as on hover. */
  litStrength?: "resting" | "full";
  /** The token of the card whose chain is shown (042/FR-010): only its arrows, at full strength; replaces `lit`. */
  chain?: string;
}

const KIND_CLASS = {
  earlier: styles.earlier,
  same: styles.same,
  late: styles.late,
  unplanned: styles.unplanned,
  toUnplanned: styles.toUnplanned,
} as const;

const MARKERS = ["earlier", "same", "late", "unplanned", "toUnplanned"] as const;

/** How a search or a chain draws a link; none: as with neither. An attribute, so the hover's class stays. */
type Strength = "outside" | "lit" | undefined;

/**
 * The data attributes of a link element, read by `markLinkTargets` (webview/contextMenu.ts) to write its
 * `data-vscode-context`: the line, the pair (`a`, `b`) and the ends as drawn (034). None for a roll-up.
 */
const linkData = (
  line: "dependency" | "related",
  a: number,
  b: number,
  from: number,
  to: number,
) => ({
  "data-link-line": line,
  "data-link-a": a,
  "data-link-b": b,
  "data-link-from": from,
  "data-link-to": to,
});
const arrowData = (arrow: DrawnArrow) =>
  arrow.link
    ? linkData("dependency", arrow.link.from, arrow.link.to, arrow.link.from, arrow.link.to)
    : undefined;

/** `data-strength` of what names these tokens: "outside" fades it, "lit" draws it as on hover. */
function strengthOf(
  ids: string,
  { lit, litStrength, chain }: Pick<ArrowLayerProps, "lit" | "litStrength" | "chain">,
): Strength {
  if (chain === undefined && !lit) return undefined;
  const tokens = ids.split(" ");
  const touches = chain === undefined ? tokens.some((t) => lit?.has(t)) : tokens.includes(chain);
  if (!touches) return "outside";
  return chain !== undefined || litStrength === "full" ? "lit" : undefined;
}

/** The box a tag leads to, written on the tag as "x y w h". */
const gotoOf = (element: HTMLElement): Box | undefined => {
  const [x = 0, y = 0, w = 0, h = 0] = (element.dataset.goto ?? "").split(" ").map(Number);
  return element.dataset.goto ? { x, y, w, h } : undefined;
};

/** How long a hover lasts after the pointer leaves a card for an empty place (ms). */
export const HOVER_GRACE_MS = 600;
/** How long the pointer stays on another card before the hover moves to it (ms). */
export const HOVER_SWITCH_MS = 300;

/** The token a card of the board answers to: `item:12`, `feat:3`, `epic:4` (what `ArrowScene` names in `tokens`). */
const KIND_OF_TIP: Readonly<Record<string, string>> = {
  item: "item",
  feature: "feat",
  epic: "epic",
};
const tokenOf = (target: Element | null): string | null => {
  const card = target?.closest("[data-id][data-tip]");
  const kind = KIND_OF_TIP[card?.getAttribute("data-tip") ?? ""];
  return card && kind ? `${kind}:${card.getAttribute("data-id") ?? ""}` : null;
};

/**
 * Hovering a card (an element with `data-id` and `data-tip` inside the parent of the layer) brings the arrows that
 * name it in `data-ids` to full strength and draws its long links in full. It only toggles a class: nothing is
 * rendered again. A tag of a lit arrow shows only when the end it leads to is not entirely on screen. The grace after
 * a card and the wait before the next one are only for reaching those tags.
 */
function useHoverStrength(
  root: RefObject<HTMLDivElement | null>,
  inView: RefObject<((box: Box) => boolean) | undefined>,
): void {
  useEffect(() => {
    const host = root.current?.parentElement;
    if (!host) return undefined;
    let current: string | null = null;
    let tagged = false;
    let later: ReturnType<typeof setTimeout> | undefined;
    let frame: number | undefined;
    const place = (): void => {
      tagged = false;
      for (const element of Array.from(
        root.current?.querySelectorAll<HTMLElement>(`.${styles.tag}.${styles.hot}`) ?? [],
      )) {
        const box = gotoOf(element);
        const near = box !== undefined && inView.current?.(box) === true;
        element.toggleAttribute("data-near", near);
        tagged ||= !near;
      }
    };
    const show = (token: string | null): void => {
      globalThis.clearTimeout(later);
      if (token === current || !root.current) return;
      for (const element of Array.from(root.current.querySelectorAll(`.${styles.hot}`)))
        element.classList.remove(styles.hot ?? "");
      current = token;
      if (token)
        for (const element of Array.from(root.current.querySelectorAll(`[data-ids~="${token}"]`)))
          element.classList.add(styles.hot ?? "");
      place();
    };
    const scrolled = (): void => {
      if (current === null || frame !== undefined) return;
      frame = globalThis.requestAnimationFrame(() => {
        frame = undefined;
        place();
      });
    };
    const over = (event: Event): void => {
      const target = event.target instanceof Element ? event.target : null;
      // Moving from a card onto its tag keeps the hover, so the tag stays and can be clicked
      if (target && root.current?.contains(target)) {
        globalThis.clearTimeout(later);
        return;
      }
      const token = tokenOf(target);
      if (!tagged) {
        show(token);
        return;
      }
      if (token === null && current !== null) {
        globalThis.clearTimeout(later);
        later = globalThis.setTimeout(() => show(null), HOVER_GRACE_MS);
        return;
      }
      if (token !== null && current !== null && token !== current) {
        globalThis.clearTimeout(later);
        later = globalThis.setTimeout(() => show(token), HOVER_SWITCH_MS);
        return;
      }
      show(token);
    };
    const leave = (): void => show(null);
    host.addEventListener("pointerover", over);
    host.addEventListener("pointerleave", leave);
    document.addEventListener("scroll", scrolled, { capture: true, passive: true });
    return () => {
      globalThis.clearTimeout(later);
      if (frame !== undefined) globalThis.cancelAnimationFrame(frame);
      host.removeEventListener("pointerover", over);
      host.removeEventListener("pointerleave", leave);
      document.removeEventListener("scroll", scrolled, { capture: true });
    };
  }, [root, inView]);
}

/** The tag at one end of a link: shown while one of its cards is hovered and the other end is off screen. */
function TagButton({
  tag,
  ids,
  kind,
  link,
  onGoTo,
  strength,
}: {
  tag: Tag;
  ids: string;
  kind: DrawnArrow["kind"];
  link?: ReturnType<typeof arrowData>;
  onGoTo?: GoTo | undefined;
  strength?: Strength;
}) {
  return (
    <span
      className={cx(
        styles.tag,
        tag.align === "end" && styles.tagEnd,
        tag.align === "center" && styles.tagCenter,
        KIND_CLASS[kind],
      )}
      style={{ left: tag.x, top: tag.y }}
      data-ids={ids}
      data-strength={strength}
      {...link}
      data-tag-id={tag.id}
      data-team={tag.team ? "" : undefined}
      data-goto={
        tag.goto
          ? `${String(tag.goto.x)} ${String(tag.goto.y)} ${String(tag.goto.w)} ${String(tag.goto.h)}`
          : undefined
      }
    >
      <Button
        variant="raw"
        title={tag.tip}
        onClick={() => {
          if (tag.goto) onGoTo?.(tag.goto, tag.flash, tag.reveal);
        }}
      >
        {tag.text}
      </Button>
    </span>
  );
}

/** Length of the light in px, its speed in px per second, and the pause between two runs in s. */
const RUNNER_PX = 28;
const RUNNER_SPEED = 320;
const RUNNER_PAUSE = 0.6;

/** The same light on every arrow: a fixed length and speed, so a long route takes longer instead of lighting up whole. */
export function runnerStyle(len = 0): CSSProperties {
  const period = RUNNER_PX + len + RUNNER_PX + RUNNER_PAUSE * RUNNER_SPEED;
  return {
    strokeDasharray: `${String(RUNNER_PX)} ${String(period - RUNNER_PX)}`,
    animationDuration: `${(period / RUNNER_SPEED).toFixed(2)}s`,
    ["--runner-from" as string]: `${String(RUNNER_PX)}px`,
    ["--runner-to" as string]: `${String(RUNNER_PX - period)}px`,
  };
}

/** A count or a label: a button that unfolds when an end of its arrow lies folded, plain text otherwise. */
function Unfolding({
  unfold,
  onUnfold,
  className,
  title,
  children,
  ...rest
}: {
  unfold: DrawnArrow["unfold"];
  onUnfold?: ArrowLayerProps["onUnfold"];
  className: string;
  style: CSSProperties;
  title: string;
  "data-ids": string;
  "data-strength": Strength;
  children: React.ReactNode;
}) {
  if (!unfold || !onUnfold)
    return (
      <span className={className} title={title} {...rest}>
        {children}
      </span>
    );
  return (
    <span className={cx(className, styles.unfolds)} {...rest}>
      <Button
        variant="raw"
        title={`${title}: click to unfold`}
        data-nopan=""
        onClick={() => onUnfold(unfold)}
      >
        {children}
      </Button>
    </span>
  );
}

/** The wide invisible path over an arrow between two cards when an end lies folded: a click unfolds it. */
function ArrowHit({
  arrow,
  onUnfold,
}: {
  arrow: DrawnArrow;
  onUnfold?: ArrowLayerProps["onUnfold"];
}) {
  const d = arrow.d ?? arrow.chevron;
  const unfold = onUnfold ? arrow.unfold : undefined;
  if (arrow.long || !d || !unfold) return null;
  return (
    <path
      className={styles.hit}
      d={d}
      data-nopan=""
      data-unfold={arrow.key}
      onClick={() => onUnfold?.(unfold)}
    >
      <title>{`${arrow.tip}: click to unfold`}</title>
    </path>
  );
}

/** The wide invisible stroke that takes the right click of a link (the menu of the link, 034). */
function LinkHit({ on, d, data, title }: { on: boolean; d: string; data: object; title: string }) {
  if (!on) return null;
  return (
    <path className={styles.menuHit} d={d} data-nopan="" {...data}>
      <title>{title}</title>
    </path>
  );
}

/**
 * The arrows of the layout, in one SVG over the lanes: blue to an earlier sprint, amber in the same one, red when the
 * predecessor comes later, dashed when it is not planned; faint until a card is hovered. Neighbours are a chevron, a
 * long link is two stubs (the whole route shows on hover), a link between two cards has a tag at each end that shows
 * on hover when the other end is off screen, a roll-up has the number of links on it. Only the ones near the screen
 * are drawn.
 */
export const ArrowLayer = memo(function ArrowLayer({
  arrows,
  related,
  width,
  height,
  clip,
  onGoTo,
  inView,
  hidden = false,
  onUnfold,
  editing = false,
  lit,
  litStrength = "resting",
  chain,
}: ArrowLayerProps) {
  const root = useRef<HTMLDivElement>(null);
  const inViewRef = useRef(inView);
  useEffect(() => {
    inViewRef.current = inView;
  }, [inView]);
  useHoverStrength(root, inViewRef);
  const near = (box: { x0: number; x1: number; y0: number; y1: number }): boolean =>
    !clip || (box.x1 >= clip.x0 && box.x0 <= clip.x1 && box.y1 >= clip.y0 && box.y0 <= clip.y1);
  const shown = arrows.filter(near);
  const strength = (ids: string): Strength => strengthOf(ids, { lit, litStrength, chain });
  return (
    <div
      ref={root}
      className={cx(styles.root, hidden && styles.hidden)}
      style={{ width, height }}
      data-arrow-layer=""
    >
      <svg className={styles.layer} width={width} height={height} aria-hidden="true">
        <defs>
          {MARKERS.map((kind) => (
            <marker
              key={kind}
              id={`pl-arrow-${kind}`}
              orient="auto"
              markerUnits="userSpaceOnUse"
              markerWidth="6"
              markerHeight="6"
              refX="0"
              refY="3"
              overflow="visible"
            >
              <path className={cx(styles.head, KIND_CLASS[kind])} d="M0 0 L6 3 L0 6 Z" />
            </marker>
          ))}
        </defs>
        {related.filter(near).map((link) => (
          <Fragment key={link.key}>
            <path
              className={styles.related}
              d={link.d}
              data-ids={`item:${String(link.a)} item:${String(link.b)}`}
              data-strength={strength(`item:${String(link.a)} item:${String(link.b)}`)}
            />
            <LinkHit
              on={editing}
              d={link.d}
              title="Related link"
              data={{
                "data-related": link.key,
                ...linkData("related", link.a, link.b, link.a, link.b),
              }}
            />
          </Fragment>
        ))}
        {shown.map((arrow) => (
          <g
            key={arrow.key}
            className={cx(styles.arrow, KIND_CLASS[arrow.kind])}
            data-ids={arrow.ids}
            data-arrow={arrow.key}
            data-strength={strength(arrow.ids)}
            data-kind={arrow.kind}
          >
            {arrow.chevron && (
              <path
                className={cx(styles.path, styles.chevron, KIND_CLASS[arrow.kind])}
                d={arrow.chevron}
              />
            )}
            {arrow.d && (
              <path
                className={cx(styles.path, KIND_CLASS[arrow.kind], arrow.long && styles.full)}
                d={arrow.d}
                markerEnd={`url(#pl-arrow-${arrow.kind})`}
              />
            )}
            {arrow.d && (
              <path
                className={cx(styles.runner, arrow.long && styles.full)}
                d={arrow.d}
                style={runnerStyle(arrow.len)}
              />
            )}
            <ArrowHit arrow={arrow} onUnfold={onUnfold} />
            {arrow.link && !arrow.long && (arrow.d ?? arrow.chevron) && (
              <LinkHit
                on={editing}
                d={(arrow.d ?? arrow.chevron)!}
                title={arrow.tip}
                data={arrowData(arrow)!}
              />
            )}
            {arrow.long && (
              <>
                <path
                  className={cx(styles.path, styles.stub, KIND_CLASS[arrow.kind])}
                  d={arrow.long.out}
                  markerEnd={`url(#pl-arrow-${arrow.kind})`}
                />
                {arrow.link && (
                  <LinkHit
                    on={editing}
                    d={arrow.long.out}
                    title={arrow.tip}
                    data={arrowData(arrow)!}
                  />
                )}
                {arrow.link && (
                  <LinkHit
                    on={editing}
                    d={arrow.long.into}
                    title={arrow.tip}
                    data={arrowData(arrow)!}
                  />
                )}
                <path
                  className={cx(styles.path, styles.stub, KIND_CLASS[arrow.kind])}
                  d={arrow.long.into}
                  markerEnd={`url(#pl-arrow-${arrow.kind})`}
                />
              </>
            )}
          </g>
        ))}
      </svg>
      {shown.map((arrow) =>
        arrow.count === undefined ? null : (
          <Unfolding
            unfold={arrow.unfold}
            onUnfold={onUnfold}
            key={`count-${arrow.key}`}
            className={cx(styles.count, KIND_CLASS[arrow.kind])}
            style={{ left: arrow.lx, top: arrow.ly }}
            title={arrow.tip}
            data-ids={arrow.ids}
            data-strength={strength(arrow.ids)}
          >
            {arrow.count}
          </Unfolding>
        ),
      )}
      {shown.map((arrow) =>
        arrow.label && !arrow.long ? (
          <Unfolding
            unfold={arrow.unfold}
            onUnfold={onUnfold}
            key={`label-${arrow.key}`}
            className={cx(styles.label, KIND_CLASS[arrow.kind])}
            style={{ left: arrow.label.x, top: arrow.label.y }}
            title={arrow.tip}
            data-ids={arrow.ids}
            data-strength={strength(arrow.ids)}
          >
            {arrow.label.text}
          </Unfolding>
        ) : null,
      )}
      {shown.flatMap((arrow) =>
        (arrow.tags ?? []).map((tag, index) => (
          <TagButton
            key={`tag-${arrow.key}-${String(index)}`}
            tag={tag}
            ids={arrow.ids}
            kind={arrow.kind}
            link={arrowData(arrow)}
            onGoTo={onGoTo}
            strength={strength(arrow.ids)}
          />
        )),
      )}
    </div>
  );
});
