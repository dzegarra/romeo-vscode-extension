import { useState } from "react";
import { Button } from "../Button/Button.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { cx } from "../cx.ts";
import { HoverPopover } from "../Popover/Popover.tsx";
import s from "./SprintPeople.module.css";

/** A person taking part in a team sprint, as the popup lists it. */
export interface SprintPersonModel {
  key: string;
  name: string;
  /** "6 h/day". */
  hours: string;
  /** The photo key (016). */
  person?: string;
  /** Added on this screen, written by the next Apply. */
  added?: boolean;
}

/** The people of one team sprint (045/FR-018): the header shows their count; the popup lists them. */
export interface SprintPeopleModel {
  team: string;
  sprint: string;
  taking: readonly SprintPersonModel[];
  /** The team's members with no entry: each can be added. */
  notTaking: readonly { key: string; name: string; person?: string }[];
  /** Members who have work here but take no part (FR-019): the mark on the count. */
  outside?: number;
}

export interface SprintPeopleProps {
  model: SprintPeopleModel;
  /** Add: `onlyThis` is "this sprint only"; false is "from this sprint on". */
  onAdd?: (key: string, onlyThis: boolean) => void;
  /** Draws the popup open (stories). */
  open?: boolean;
  /** The person whose choice is showing (stories). */
  adding?: string;
}

/**
 * The count of people taking part in a team sprint, with a mark when a member has work here but takes no part.
 * Hovering or focusing it opens the popup: the people taking part (avatar, name, hours per day), then "Not taking
 * part" with Add (this sprint only, or from this sprint on).
 */
export function SprintPeople({ model, onAdd, open, adding: start }: SprintPeopleProps) {
  const [adding, setAdding] = useState<string | undefined>(start);
  const n = model.taking.length;
  const label = `${model.team} · ${model.sprint}: ${String(n)} ${n === 1 ? "person" : "people"} taking part`;
  const outside = model.outside ?? 0;
  const body = (
    <div className={s.card}>
      <div className={s.title}>
        {model.team} · {model.sprint}
      </div>
      {n === 0 ? (
        <div className={s.quiet}>Nobody takes part yet</div>
      ) : (
        <ul className={s.list}>
          {model.taking.map((p) => (
            <li key={p.key} className={s.row}>
              <Avatar
                name={p.name}
                size="sm"
                card={false}
                {...(p.person ? { person: p.person } : {})}
              />
              <span className={s.name}>{p.name}</span>
              {p.added && <span className={s.added}>added</span>}
              <span className={s.hours}>{p.hours}</span>
            </li>
          ))}
        </ul>
      )}
      {model.notTaking.length > 0 && (
        <>
          <div className={s.sub}>Not taking part</div>
          <ul className={s.list}>
            {model.notTaking.map((p) => (
              <li key={p.key} className={cx(s.row, s.off)}>
                <Avatar
                  name={p.name}
                  size="sm"
                  card={false}
                  {...(p.person ? { person: p.person } : {})}
                />
                <span className={s.name}>{p.name}</span>
                {adding === p.key ? (
                  <span className={s.choice}>
                    <Button
                      variant="link"
                      compact
                      onClick={() => {
                        onAdd?.(p.key, true);
                        setAdding(undefined);
                      }}
                    >
                      This sprint only
                    </Button>
                    <Button
                      variant="link"
                      compact
                      onClick={() => {
                        onAdd?.(p.key, false);
                        setAdding(undefined);
                      }}
                    >
                      From this sprint on
                    </Button>
                  </span>
                ) : (
                  <Button
                    variant="link"
                    compact
                    icon="plus"
                    ariaLabel={`Add ${p.name}`}
                    onClick={() => setAdding(p.key)}
                  >
                    Add
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
  return (
    <span className={s.count}>
      <HoverPopover
        label={label}
        content={body}
        openOnFocus
        minWidth={0}
        side="bottom"
        align="start"
        {...(open ? { open } : {})}
      >
        <Button
          variant="ghost"
          compact
          icon="users"
          ariaLabel={`${label}${outside > 0 ? `; ${String(outside)} with work here and no part` : ""}`}
        >
          <span className={cx(outside > 0 && s.warn)}>
            {n}
            {outside > 0 && (
              <span className={s.mark} aria-hidden>
                ⚠
              </span>
            )}
          </span>
        </Button>
      </HoverPopover>
    </span>
  );
}
