import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import { Button } from "../Button/Button.tsx";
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
    <div
      className={s.card}
      role="dialog"
      aria-label={`Link #${from} to #${to}`}
      aria-busy={writing}
    >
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
