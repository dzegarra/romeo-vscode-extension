import { useEffect, useRef, useState } from "react";
import type { PersonCardModel } from "../../../core/cards/person";
import { copyEmail } from "../../persons.tsx";
import { AvatarFace } from "../Avatar/AvatarFace.tsx";
import { Glyph } from "../icons.tsx";
import s from "./PersonCard.module.css";

/** How long the copy button says "Copied". */
export const COPIED_MS = 2000;

export interface PersonCardProps {
  /** What the host holds of the person; the card draws what is there and leaves the rest out. */
  card: Pick<PersonCardModel, "name" | "email" | "teams" | "daysOff" | "reviewer">;
  /** The photo key (016); "You" takes the user's own key through the avatar. */
  person?: string;
  /** "On PR 61": the pull request the reviewer line is about. */
  pr?: number;
  /** Starts as "Copied" (stories). */
  copied?: boolean;
}

/** The email line: the address and its "Copy email" button, which says "Copied" for 2 s. */
function Email({ email, copied: start }: { email: string; copied?: boolean }) {
  const [copied, setCopied] = useState(start === true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const press = () => {
    copyEmail(email);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };
  return (
    <span className={s.mail}>
      <span className={s.clip}>{email}</span>
      <button
        type="button"
        className={copied ? `${s.copy} ${s.ok}` : s.copy}
        aria-label={copied ? "Email copied" : "Copy email"}
        title={copied ? undefined : "Copy email"}
        onClick={press}
      >
        <Glyph name={copied ? "check" : "copy"} size={12} />
        {copied ? <span>Copied</span> : null}
      </button>
    </span>
  );
}

/**
 * The card of a person (018 FR-011): photo or initials at 44 px, name, email with its copy button,
 * then the lines the view knows: teams, days off, and the vote and role of a reviewer. A line with
 * nothing to say is left out (constitution II): no email, no "unknown" text.
 */
export function PersonCard({ card, person, pr, copied }: PersonCardProps) {
  const { name, email, teams, daysOff, reviewer } = card;
  const rows: [string, string][] = [];
  if (teams?.length) rows.push(["Teams", teams.join(", ")]);
  if (daysOff?.length) rows.push(["Days off", daysOff.join(", ")]);
  if (reviewer) rows.push([pr === undefined ? "Review" : `On PR ${pr}`, reviewer.text]);
  return (
    <div className={s.root}>
      <div className={s.head}>
        <AvatarFace name={name} size="lg" {...(person ? { person } : {})} />
        <div className={s.who}>
          <span className={s.name}>{name}</span>
          {email ? <Email email={email} {...(copied ? { copied } : {})} /> : null}
        </div>
      </div>
      {rows.length ? (
        <dl className={s.rows}>
          {rows.map(([k, v]) => (
            <div key={k} className={s.row}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
