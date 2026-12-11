// The colour of an activity in the Members capacity view (045/FR-005): the n-th activity of the process's
// Activity list takes `--activity-n`, wrapping after 10; no activity is grey. Pure.
const ACTIVITY_COUNT = 10;

export function activityColor(index: number | undefined): string {
  if (index === undefined || !Number.isInteger(index) || index < 0) return "var(--fg-muted)";
  return `var(--activity-${(index % ACTIVITY_COUNT) + 1})`;
}
