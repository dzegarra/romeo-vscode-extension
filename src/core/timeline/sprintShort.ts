import { isCurrent } from "./axis.ts";

export type SprintChipStatus = "current" | "finished" | "future" | "nodates";

const WORD = /^\p{L}+$/u;
const NUMBER = /^\d+(?:\.\d+)*$/;
const LETTER_NUMBER = /^\p{L}+\d+$/u;

/**
 * The short text of a sprint chip: from the last path segment, the last "<word> <number>" pair
 * gives the word's initial plus the number ("Sprint 12" is S12, "Release 2.1 S4" is S4); a token
 * like "S4" stays as it is; with no number, the first 3 letters ("Hardening" is Har).
 */
export function sprintShort(name: string): string {
  const segment = (
    name
      .split(/[\\/]/)
      .filter((p) => p.trim() !== "")
      .at(-1) ?? ""
  ).trim();
  const tokens = segment.split(/\s+/).filter(Boolean);
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i]!;
    if (LETTER_NUMBER.test(t)) return t;
    const word = tokens[i - 1];
    if (NUMBER.test(t) && word !== undefined && WORD.test(word))
      return `${word.charAt(0).toUpperCase()}${t}`;
  }
  return segment.slice(0, 3);
}

export interface SprintDates {
  start?: string;
  finish?: string;
  timeFrame?: "past" | "current" | "future";
}

/** Current: the team says so, the process says so, or today is within its dates. */
export function sprintStatus(
  sprint: SprintDates,
  now: Date,
  teamCurrent = false,
): SprintChipStatus {
  const dated = sprint.start !== undefined && sprint.finish !== undefined;
  if (
    teamCurrent ||
    sprint.timeFrame === "current" ||
    (dated && isCurrent({ start: sprint.start!, finish: sprint.finish! }, now))
  )
    return "current";
  if (sprint.timeFrame === "past") return "finished";
  if (sprint.timeFrame === "future") return "future";
  if (!dated) return "nodates";
  const pad = (n: number): string => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return today < sprint.start! ? "future" : "finished";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(iso: string): { d: number; m: number; y: number } | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : undefined;
}

/** "23 Nov – 4 Dec 2026", or with both years when they differ; "" without both dates. */
export function sprintRange(start?: string, finish?: string): string {
  const a = start ? parts(start) : undefined;
  const b = finish ? parts(finish) : undefined;
  if (!a || !b) return "";
  const mon = (p: { m: number }) => MONTHS[p.m] ?? "";
  return a.y === b.y
    ? `${a.d} ${mon(a)} – ${b.d} ${mon(b)} ${b.y}`
    : `${a.d} ${mon(a)} ${a.y} – ${b.d} ${mon(b)} ${b.y}`;
}

const STATUS_TEXT: Record<SprintChipStatus, string> = {
  current: "current",
  finished: "finished",
  future: "not started",
  nodates: "no dates",
};

/** The second line of the chip's tooltip: "23 Nov – 4 Dec 2026 · current". */
export function sprintLine(s: SprintDates & { status: SprintChipStatus }): string {
  const range = sprintRange(s.start, s.finish);
  return range ? `${range} · ${STATUS_TEXT[s.status]}` : STATUS_TEXT[s.status];
}
