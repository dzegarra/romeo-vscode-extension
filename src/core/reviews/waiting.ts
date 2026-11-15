import { workingDaysLeft } from "../sprints/workingDays";

// How long a review has waited (009 FR-003, research R2): the working days of the user's team
// after the publication day, up to today included. 0 on the day of publication.

const DAY_MS = 86_400_000;
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

export function workingDaysWaited(
  publishedAt: string,
  today: string,
  workingDays: readonly string[],
): number {
  const from = nextDay(publishedAt.slice(0, 10));
  return from > today ? 0 : workingDaysLeft(from, today, workingDays);
}
