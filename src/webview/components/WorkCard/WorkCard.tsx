import {
  AnimatePresence,
  animate,
  motion,
  MotionGlobalConfig,
  useIsPresent,
  useReducedMotion,
  type AnimationPlaybackControls,
} from "motion/react-sync";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import type { CardDensity, CardShell, CardTone } from "../../../core/cards/models.ts";
import { TRANSITION } from "../../motion.tsx";
import { cx } from "../cx.ts";
import { CardConfetti, useConfettiOpacity } from "./CardConfetti.tsx";
import s from "./WorkCard.module.css";

export interface WorkCardProps {
  /** The tone and the frame of the card (a `card` prop, not a spread: React keeps `key` for itself). */
  card: CardShell;
  density?: CardDensity;
  /** The element: `article` (a list item), or `li` when the card sits in a tree. */
  as?: "article" | "li";
  /** A click selects the card: only then the hover lights it and the pointer is a hand. */
  selectable?: boolean;
  /** A click anywhere on the card acts (a compact card that unfolds): the hover lights it like `selectable`. */
  clickable?: boolean;
  /** Its work item is in the Details panel. */
  selected?: boolean;
  /** Lit by the hover of another card of its work item: adds the global class `is-hl` too. */
  highlighted?: boolean;
  /** Loading: three or four grey lines in place of the content (`children` are not drawn). */
  skeleton?: 3 | 4 | boolean;
  /** The accessible name of the card. */
  label: string;
  /** The `data-vscode-context` of the card (017). */
  contextMenu?: string;
  /** Extra classes of the root element (the host's own styling hooks). */
  className?: string;
  /** Extra props of the root element: `onClick`, `onKeyDown`, `role`, `data-action`... */
  rootProps?: HTMLAttributes<HTMLElement> & Record<`data-${string}`, string | number | undefined>;
  children?: ReactNode;
}

const TONES: Readonly<Record<CardTone, string | undefined>> = {
  neutral: undefined,
  red: s.toneRed,
  amber: s.toneAmber,
  blue: s.toneBlue,
  green: s.toneGreen,
};

/** The widths of the grey lines of a loading card, in percent. */
const SKELETON_LINES = [38, 92, 64, 48] as const;

/**
 * The content of one density. On a switch the old face stays while it fades out, out of the flow (so
 * the card already has the height of the new one) and inert (no focus, no click, not read out).
 */
function Face({ density, children }: { density: CardDensity; children?: ReactNode }) {
  const present = useIsPresent();
  // React 18 has no `inert` prop: the attribute goes in as a spread.
  const inert = present ? {} : { inert: "" };
  return (
    <motion.div
      className={cx(s.face, density === "compact" && s.faceCompact, !present && s.leaving)}
      {...inert}
      aria-hidden={present ? undefined : true}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={TRANSITION}
    >
      {children}
    </motion.div>
  );
}

/**
 * The normal and compact morph: the height of the card glides from the old size to the new one while
 * the faces crossfade. A real height (not Motion's `layout`, which scales the box and squashes the
 * text), so the cards below follow in the real layout. The height is pinned in a layout effect,
 * before the paint, so nothing jumps on the first frame.
 */
class DensityMorph {
  /** The height of the card, kept current (a fold inside it changes it without a render of the card). */
  private lastHeight = 0;
  private tween: AnimationPlaybackControls | undefined;
  /** The old face is still fading out. */
  private leaving = false;

  /** Follows the height of the card; returns the cleanup. */
  observe(element: HTMLElement): () => void {
    this.lastHeight = element.offsetHeight;
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            this.lastHeight = element.offsetHeight;
          });
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      this.tween?.stop();
    };
  }

  /** The density changed: the new face is in the flow, the old one is out of it, fading. */
  switched(element: HTMLElement, reduced: boolean): void {
    const running = this.tween;
    // In the middle of a morph the card has the height of that frame.
    const from = running ? element.offsetHeight : this.lastHeight;
    running?.stop();
    this.tween = undefined;
    element.style.height = "";
    const to = element.offsetHeight;
    if (MotionGlobalConfig.skipAnimations) return;
    // The old face fades out over the new one: a taller one must not spill over the cards below.
    this.leaving = true;
    element.style.overflow = "clip";
    if (reduced || !from || from === to) return;
    element.style.height = `${String(from)}px`;
    const current = animate(element, { height: [from, to] }, TRANSITION);
    this.tween = current;
    void current.then(() => {
      if (this.tween === current) {
        this.tween = undefined;
        element.style.height = "";
        this.release(element);
      }
    });
  }

  /** The old face is gone. */
  exited(element: HTMLElement | null): void {
    this.leaving = false;
    if (element) this.release(element);
  }

  private release(element: HTMLElement): void {
    if (!this.tween && !this.leaving) element.style.overflow = "";
  }
}

/** The ref of the card's root and the `onExitComplete` of its faces (see DensityMorph). */
function useDensityMorph(density: CardDensity) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion() ?? false;
  const [morph] = useState(() => new DensityMorph());
  const previous = useRef(density);
  useEffect(() => (root.current ? morph.observe(root.current) : undefined), [morph]);
  useLayoutEffect(() => {
    if (previous.current !== density && root.current) {
      previous.current = density;
      morph.switched(root.current, reduced);
    }
  }, [density, morph, reduced]);
  return { root, onExitComplete: () => morph.exited(root.current) };
}

/**
 * The shell every card shares, normal or compact (48 px, one fixed height). It draws only what all of
 * them have: the root with its tone, frame, selection, highlight, data attributes and menu context.
 * What goes inside is the card's: `children`.
 */
export function WorkCard(props: WorkCardProps) {
  const {
    card,
    density = "normal",
    as: Tag = "article",
    selectable = false,
    clickable = false,
    selected = false,
    highlighted = false,
    skeleton,
    className,
    rootProps,
  } = props;
  const { root, onExitComplete } = useDensityMorph(density);
  // 022 FR-017: finished a short while ago, the card keeps its confetti and is not faded.
  const confetti = useConfettiOpacity(card.finishedAt);
  const classes = cx(
    s.card,
    TONES[card.tone],
    density === "compact" && s.compact,
    skeleton && s.skeleton,
    card.faded && confetti === undefined && s.faded,
    card.completed && s.completed,
    card.dashed && s.dashed,
    card.current && s.current,
    (selectable || clickable) && s.selectable,
    selected && s.selected,
    highlighted && [s.lit, "is-hl"].join(" "),
    className,
  );
  const lines = skeleton === 4 ? 4 : 3;
  const layer =
    confetti !== undefined && !skeleton ? (
      <CardConfetti seed={card.key} opacity={confetti} />
    ) : null;
  const common = {
    role: Tag === "li" ? "treeitem" : "listitem",
    tabIndex: 0,
    "data-vscode-context": props.contextMenu,
    ...rootProps,
    className: classes,
    "data-key": card.key,
    "data-wi": card.workItem,
    "aria-current": card.current ? ("true" as const) : undefined,
    "aria-label": props.label,
  };
  const content = skeleton ? (
    SKELETON_LINES.slice(0, lines).map((width) => (
      <i key={width} className={s.line} style={{ width: `${width}%` }} />
    ))
  ) : (
    <div className={s.stack}>
      <AnimatePresence
        presenceAffectsLayout={false}
        initial={false}
        onExitComplete={onExitComplete}
      >
        <Face key={density} density={density}>
          {props.children}
        </Face>
      </AnimatePresence>
    </div>
  );
  // `ref` types differ between the two elements: the root is read as an HTMLElement only.
  const ref = root as React.RefObject<HTMLElement & HTMLLIElement>;
  return Tag === "li" ? (
    <li ref={ref} {...common} aria-busy={skeleton ? true : undefined}>
      {layer}
      {content}
    </li>
  ) : (
    <article ref={ref} {...common} aria-busy={skeleton ? true : undefined}>
      {layer}
      {content}
    </article>
  );
}
