// The four settings the PRs tab's boxes write and read (020 FR-005, FR-009): pure, no `vscode`.

export type ReviewedPeriod = "hidden" | "active" | "day" | "week" | "fortnight";
export type CompletedPeriod = "hidden" | "day" | "week" | "fortnight";

export interface PrOptions {
  /** `romeo-azdo.reviews.includeOptional` */
  includeOptional: boolean;
  /** `romeo-azdo.reviews.reviewedPeriod` */
  reviewedPeriod: ReviewedPeriod;
  /** `romeo-azdo.pullRequests.completedPeriod` */
  completedPeriod: CompletedPeriod;
  /** `romeo-azdo.pullRequests.showDrafts` */
  showDrafts: boolean;
}

export const DEFAULT_PR_OPTIONS: PrOptions = {
  includeOptional: false,
  reviewedPeriod: "hidden",
  completedPeriod: "day",
  showDrafts: true,
};

/** The page's key of each option, and the setting it writes (the only four a page may set). */
export const PR_OPTION_SETTINGS = {
  includeOptional: "reviews.includeOptional",
  reviewedPeriod: "reviews.reviewedPeriod",
  completedPeriod: "pullRequests.completedPeriod",
  showDrafts: "pullRequests.showDrafts",
} as const satisfies Record<keyof PrOptions, string>;

export type PrOptionKey = keyof PrOptions;

const REVIEWED: readonly string[] = ["hidden", "active", "day", "week", "fortnight"];
const COMPLETED: readonly string[] = ["hidden", "day", "week", "fortnight"];

export function isPrOptionKey(key: unknown): key is PrOptionKey {
  return typeof key === "string" && Object.hasOwn(PR_OPTION_SETTINGS, key);
}

/** Whether `value` is allowed for `key`. */
export function isPrOptionValue(key: PrOptionKey, value: unknown): boolean {
  switch (key) {
    case "includeOptional":
    case "showDrafts":
      return typeof value === "boolean";
    case "reviewedPeriod":
      return typeof value === "string" && REVIEWED.includes(value);
    case "completedPeriod":
      return typeof value === "string" && COMPLETED.includes(value);
  }
}

/** The options from raw setting values: a value that is not valid reads as its default. */
export function normalizePrOptions(raw: Partial<Record<PrOptionKey, unknown>>): PrOptions {
  const d = DEFAULT_PR_OPTIONS;
  return {
    includeOptional: isPrOptionValue("includeOptional", raw.includeOptional)
      ? (raw.includeOptional as boolean)
      : d.includeOptional,
    reviewedPeriod: isPrOptionValue("reviewedPeriod", raw.reviewedPeriod)
      ? (raw.reviewedPeriod as ReviewedPeriod)
      : d.reviewedPeriod,
    completedPeriod: isPrOptionValue("completedPeriod", raw.completedPeriod)
      ? (raw.completedPeriod as CompletedPeriod)
      : d.completedPeriod,
    showDrafts: isPrOptionValue("showDrafts", raw.showDrafts)
      ? (raw.showDrafts as boolean)
      : d.showDrafts,
  };
}

const DAY_MS = 86_400_000;
const WINDOW_DAYS = { day: 1, week: 7, fortnight: 14 } as const;

/** The window of a period in ms (24 h, 7 d, 14 d); 0 when it lists nothing or only open PRs. */
export function periodWindowMs(period: ReviewedPeriod | CompletedPeriod): number {
  return period === "day" || period === "week" || period === "fortnight"
    ? WINDOW_DAYS[period] * DAY_MS
    : 0;
}
