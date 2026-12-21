import { useEffect, useState, type ReactNode } from "react";
import { cx } from "../cx.ts";
import { Button } from "../Button/Button.tsx";
import { POPOVER_WIDTH } from "../Popover/Popover.tsx";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import {
  describeLink,
  endsOf,
  type KindOffer,
  type LinkKind,
} from "../../../core/planner/linkEdits.ts";
import s from "./LinkCard.module.css";

/** What the tooltip of an id says: its type and title, its sprint and team, its parent (type and title, as the data names it). */
export interface LinkEndInfo {
  type: string;
  title: string;
  sprint?: string;
  team?: string;
  parent?: string;
}

export interface LinkCardProps {
  /** The two ends of the drop, from the dragged handle to the target. */
  from: number;
  to: number;
  /** The five kinds, as `linkOffers` gives them. */
  offers: readonly KindOffer[];
  /** What each id says on hover; a missing end is "not loaded". */
  ends?: Readonly<Record<number, LinkEndInfo | undefined>>;
  /** The write is running: the kinds are off. */
  writing?: boolean;
  /** The host refused or failed the write. */
  error?: string;
  onChoose?: (link: LinkKind) => void;
  onCancel?: () => void;
}

const REASON = {
  already: "That link is already there.",
  cycle: "The link would close a cycle of dependencies.",
} as const;

/** The native tooltip of an id (the "not loaded" case says so). */
export function endTooltip(id: number, info: LinkEndInfo | undefined): string {
  if (!info) return `#${String(id)} · not loaded`;
  return [
    `${info.type} #${String(id)}`,
    info.title,
    [info.sprint, info.team].filter(Boolean).join(" · "),
    info.parent ?? "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The card of a new link: which kind to make between two cards. Dependency both ways (red when the predecessor is
 * planned later, off with its reason when it is there or would close a cycle), Related, Duplicate both ways.
 */
export function LinkCard({
  from,
  to,
  offers,
  ends,
  writing,
  error,
  onChoose,
  onCancel,
}: LinkCardProps) {
  const id = (n: number): ReactNode => (
    <span className={s.id} title={endTooltip(n, ends?.[n])}>
      #{n}
    </span>
  );
  const label = (link: LinkKind): ReactNode => {
    if (link.kind === "related") return "Related link";
    const [x, y] = endsOf(link);
    return link.kind === "dependency" ? (
      <>
        {id(x)} first, then {id(y)}
      </>
    ) : (
      <>
        {id(x)} is a duplicate of {id(y)}
      </>
    );
  };
  const section = (kind: LinkKind["kind"]) =>
    kind === "dependency" ? "Dependency" : kind === "related" ? "Generic" : "Duplicate";
  return (
    <div className={s.card}>
      <b className={s.title}>
        New link {id(from)} – {id(to)}
      </b>
      <span className={s.note}>Which kind of link?</span>
      {offers.map((offer, index) => {
        const heading = offers[index - 1]?.link.kind !== offer.link.kind;
        return (
          <div key={describeLink(offer.link)} className={s.entry}>
            {heading && <span className={s.section}>{section(offer.link.kind)}</span>}
            <div className={cx(s.option, offer.late && s.late)}>
              <Button
                variant="secondary"
                block
                disabled={writing || offer.off !== undefined}
                onClick={() => onChoose?.(offer.link)}
              >
                {label(offer.link)}
              </Button>
            </div>
            {offer.off && <span className={s.note}>{REASON[offer.off]}</span>}
            {offer.late && !offer.off && offer.link.kind === "dependency" && (
              <span className={s.warning} role="alert">
                {`#${offer.link.first} is planned later than #${offer.link.then}.`}
              </span>
            )}
          </div>
        );
      })}
      {writing && <span className={s.note}>Writing the link…</span>}
      {error && (
        <span className={s.error} role="alert">
          {error}
        </span>
      )}
      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

export interface LinkCardPopoverProps extends LinkCardProps {
  /** The live target card, or a point (virtual anchor) when the card is gone; the popover flips by itself. */
  anchor: PopoverAnchor;
  /** Escape closed it (a press outside does not). Cancel calls `onCancel`. */
  onClose?: () => void;
}

type PopoverAnchor = NonNullable<React.ComponentProps<typeof PopoverContent>["anchor"]>;

/** The drop point as an anchor of no size. */
export function pointAnchor(at: { x: number; y: number }): {
  getBoundingClientRect: () => DOMRect;
} {
  return { getBoundingClientRect: () => new DOMRect(at.x, at.y, 0, 0) };
}

/**
 * `LinkCard` on baby-ui's Popover, under (or over, when short of room) its anchor. It takes no focus and closes on Escape and
 * Cancel only: a press outside leaves it open. It is the one dialog: named "Link #a to #b", busy while it writes.
 */
export function LinkCardPopover({ anchor, onClose, ...card }: LinkCardPopoverProps) {
  // The card is portalled; its tokens come from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | undefined>();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = typeof anchor === "function" ? anchor() : anchor;
    const node = el && "current" in el ? el.current : el;
    setThemed(
      node instanceof Element
        ? (node.closest<HTMLElement>('[class*="bu-theme-"]') ?? undefined)
        : undefined,
    );
    // Base UI does not animate a popover that mounts already open: the first render is closed.
    setReady(true);
  }, [anchor]);
  return (
    <Popover
      open={ready}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "escape-key") onClose?.();
      }}
    >
      <PopoverContent
        anchor={anchor}
        align="start"
        sideOffset={6}
        initialFocus={false}
        finalFocus={false}
        className={s.popup}
        style={{ width: POPOVER_WIDTH }}
        aria-label={`Link #${card.from} to #${card.to}`}
        aria-busy={card.writing || undefined}
        {...(themed ? { container: themed } : {})}
      >
        <LinkCard {...card} />
      </PopoverContent>
    </Popover>
  );
}
