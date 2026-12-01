// The model of the PersonCard (018 FR-011): what the card of a person tells, whatever the view.
// Every line is optional: unknown data leaves its line out, silently (constitution II). Pure.

import { cardVote, voteWords } from "./pullRequestCard";
import type { CardVote } from "./models";

export interface PersonCardReviewer {
  vote: CardVote;
  required: boolean;
  /** "waits for the author · required". */
  text: string;
}

export interface PersonCardModel {
  /** The key the page asked with (a photo key, else any text it uses to find the person again). */
  key: string;
  name: string;
  /** The sign-in name, only when it looks like an email address. */
  email?: string;
  /** The followed teams the person is a member of. */
  teams?: string[];
  /** Days off of the current sprint as ranges: "Thu 12 – Fri 13". */
  daysOff?: string[];
  /** Supplied by the page from the PR card it holds. */
  reviewer?: PersonCardReviewer;
}

export interface PersonCardInput {
  key: string;
  name: string;
  uniqueName?: string;
  teams?: readonly string[];
  /** ISO days (`YYYY-MM-DD`) off in the current sprint. */
  daysOff?: readonly string[];
  reviewer?: { vote: number; required: boolean; you?: boolean };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The reviewer line of a PR card's tip, without the name: the vote, then the role. */
export function reviewerPart(r: {
  vote: number;
  required: boolean;
  you?: boolean;
}): PersonCardReviewer {
  const vote = cardVote(r.vote);
  return {
    vote,
    required: r.required,
    text: `${voteWords(vote, r.you === true)} · ${r.required ? "required" : "optional"}`,
  };
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function label(ms: number): string {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}`;
}

/** The next day that is not a weekend day: Friday and the Monday after are one range. */
function nextWorking(ms: number): number {
  let n = ms + DAY_MS;
  while ([0, 6].includes(new Date(n).getUTCDay())) n += DAY_MS;
  return n;
}

/** "Thu 12", "Thu 12 – Fri 13": consecutive days (a weekend between does not break a range). */
export function dayOffRanges(days: readonly string[]): string[] {
  const times = [
    ...new Set(
      days
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .map((d) => Date.parse(d))
        .filter((t) => !Number.isNaN(t)),
    ),
  ].sort((a, b) => a - b);
  const out: string[] = [];
  let start: number | undefined;
  let last = 0;
  const close = () => {
    if (start !== undefined)
      out.push(start === last ? label(start) : `${label(start)} – ${label(last)}`);
  };
  for (const t of times) {
    const joins = start !== undefined && (t === last + DAY_MS || t === nextWorking(last));
    if (!joins) {
      close();
      start = t;
    }
    last = t;
  }
  close();
  return out;
}

export function personCard(input: PersonCardInput): PersonCardModel {
  const email = input.uniqueName?.trim();
  const ranges = input.daysOff ? dayOffRanges(input.daysOff) : [];
  return {
    key: input.key,
    name: input.name,
    ...(email && EMAIL.test(email) ? { email } : {}),
    ...(input.teams?.length ? { teams: [...input.teams] } : {}),
    ...(ranges.length ? { daysOff: ranges } : {}),
    ...(input.reviewer ? { reviewer: reviewerPart(input.reviewer) } : {}),
  };
}
