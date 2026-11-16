import type { Sprint } from "../sprints/model";
import type { Distance } from "./inputs";

// How far an item's sprint is from today (011 research R4). The sprint is the one of 003, found
// by its iteration path: no heuristic on the path's text, no type or state name.

const DAY_MS = 86_400_000;
const dayNumber = (ymd: string) => Math.floor(Date.parse(`${ymd}T00:00:00Z`) / DAY_MS);

export function distanceOf(
  iterationPath: string,
  sprints: readonly Sprint[],
  today: string,
): Distance {
  const path = iterationPath.toLowerCase();
  const sprint = sprints.find((s) => s.path.toLowerCase() === path && s.start && s.finish);
  if (!sprint?.start || !sprint.finish) return { kind: "none" };
  const now = dayNumber(today);
  const start = dayNumber(sprint.start);
  const finish = dayNumber(sprint.finish);
  if (Number.isNaN(now) || Number.isNaN(start) || Number.isNaN(finish)) return { kind: "none" };
  if (now < start) return { kind: "future", days: start - now };
  if (now > finish) return { kind: "past", days: now - finish };
  return { kind: "current" };
}

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export function distanceText(d: Distance): string {
  switch (d.kind) {
    case "current":
      return "current sprint";
    case "future":
      return `starts in ${days(d.days)}`;
    case "past":
      return `ended ${days(d.days)} ago`;
    case "none":
      return "no sprint";
  }
}
