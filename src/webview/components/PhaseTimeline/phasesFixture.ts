import type { PrPhasesModel } from "../../protocol.ts";

/** The completed PR of the board prs-020-1: took 1 d 6 h, Monday 9:00 to Tuesday 15:00 (local time). */
export const PHASES: PrPhasesModel = {
  total: "1 d 6 h",
  segments: [
    {
      kind: "draft",
      label: "Draft",
      duration: "1 h",
      start: "2026-11-30T09:00:00",
      end: "2026-11-30T10:00:00",
      from: 0,
      width: 0.0714,
    },
    {
      kind: "review",
      label: "In review",
      duration: "1 d",
      start: "2026-11-30T10:00:00",
      end: "2026-12-01T09:00:00",
      from: 0.0714,
      width: 0.5,
    },
    {
      kind: "author",
      label: "Waiting for the author",
      duration: "4 h",
      start: "2026-11-30T17:00:00",
      end: "2026-12-01T12:00:00",
      from: 0.5714,
      width: 0.2857,
    },
    {
      kind: "review",
      label: "In review",
      duration: "2 h",
      start: "2026-12-01T12:00:00",
      end: "2026-12-01T14:00:00",
      from: 0.8571,
      width: 0.0714,
    },
    {
      kind: "merge",
      label: "Ready to merge",
      duration: "1 h",
      start: "2026-12-01T14:00:00",
      end: "2026-12-01T15:00:00",
      from: 0.9286,
      width: 0.0714,
    },
  ],
  events: [
    { kind: "published", text: "Published", at: "2026-11-30T10:00:00", position: 0.0714 },
    {
      kind: "wait",
      text: "User 2 waits for the author",
      at: "2026-11-30T17:00:00",
      position: 0.5714,
    },
    { kind: "push", text: "Push", at: "2026-12-01T12:00:00", position: 0.7857 },
    { kind: "approve", text: "User 2 approved", at: "2026-12-01T13:30:00", position: 0.8929 },
    { kind: "approve", text: "User 3 approved", at: "2026-12-01T14:00:00", position: 0.9286 },
  ],
  totals: [
    { kind: "draft", label: "Draft", duration: "1 h" },
    { kind: "review", label: "In review", duration: "1 d" },
    { kind: "author", label: "Waiting for the author", duration: "4 h" },
    { kind: "merge", label: "Ready to merge", duration: "1 h" },
  ],
};

/** One short phase, no marks: a PR merged in an hour. */
export const PHASES_SHORT: PrPhasesModel = {
  total: "1 h",
  segments: [
    {
      kind: "merge",
      label: "Ready to merge",
      duration: "1 h",
      start: "2026-12-01T09:00:00",
      end: "2026-12-01T10:00:00",
      from: 0,
      width: 1,
    },
  ],
  events: [],
  totals: [{ kind: "merge", label: "Ready to merge", duration: "1 h" }],
};

/** Many marks: a push every few hours and three approvals. */
export const PHASES_BUSY: PrPhasesModel = {
  ...PHASES,
  events: [
    ...PHASES.events,
    { kind: "push", text: "Push", at: "2026-11-30T11:00:00", position: 0.15 },
    { kind: "push", text: "Push", at: "2026-11-30T13:00:00", position: 0.3 },
    { kind: "push", text: "Push", at: "2026-11-30T15:00:00", position: 0.45 },
    { kind: "reject", text: "User 4 rejected", at: "2026-11-30T16:00:00", position: 0.52 },
    { kind: "autoComplete", text: "Auto-complete set", at: "2026-12-01T14:00:00", position: 0.96 },
  ],
};
