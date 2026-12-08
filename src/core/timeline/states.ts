import type { ProcessModel } from "../process/model";
import { sameName } from "../process/names";
import { classify, stateInfo, type ClassifyOptions } from "../process/stateCategory";
import { typeInfo } from "../process/processModel";
import { axisPosition } from "./axis";
import { hex } from "./color";
import type { AxisDay, Mark, Span } from "./types";

// The states of a work item row (014 FR-004; TIMELINE-35): the item's updates (API-WI-6,
// API-WI-19) become spans by state category, never by state name (constitution I).
//   Proposed            not started (light, strong or custom), with the state color
//   InProgress/Resolved in the process colour of the state
//   Completed/Removed   a round badge (mark "finish") at the change, nothing after it
//   unknown state       neutral, with its own name
// A moment on a day off is drawn on the next working day unless the weekends are shown (the
// axis has no column for it then, so `axisPosition` already does that).

const sameColor = (a: string | undefined, b: string | undefined): boolean =>
  a !== undefined && b !== undefined && hex(a)!.toLowerCase() === hex(b)!.toLowerCase();

/**
 * The look of a Proposed state: "custom" when its color is overridden; "strong" when an
 * earlier Proposed state of the type (process order) has the same color and neither is
 * overridden; else "light". The span carries the state's color.
 */
export function notStartedLook(
  model: ProcessModel,
  type: string,
  state: string,
): Pick<Span, "notStarted" | "colour"> {
  const states = typeInfo(model, type)?.states ?? [];
  const index = states.findIndex((s) => sameName(s.name, state));
  const info = states[index];
  const colour = hex(info?.color);
  const withColour = (notStarted: NonNullable<Span["notStarted"]>) => ({
    notStarted,
    ...(colour ? { colour } : {}),
  });
  if (!info) return { notStarted: "light" };
  if (info.overridden) return withColour("custom");
  const earlier = states
    .slice(0, index)
    .some((s) => s.category === "Proposed" && !s.overridden && sameColor(s.color, info.color));
  return withColour(earlier ? "strong" : "light");
}

/**
 * The look of a task's "Not started" bar: the task's state when it is Proposed, else the first
 * Proposed state of its type (process order); light without a color when the type has none.
 */
export function taskNotStartedLook(
  model: ProcessModel,
  type: string,
  state: string,
): Pick<Span, "notStarted" | "colour"> {
  if (classify(model, type, state) === "Proposed") return notStartedLook(model, type, state);
  const first = typeInfo(model, type)?.states.find((s) => s.category === "Proposed");
  return first ? notStartedLook(model, type, first.name) : { notStarted: "light" };
}

/** The part of an update this module reads (API-WI-6). */
export interface StateUpdate {
  rev: number;
  revisedBy?: { displayName?: string };
  revisedDate?: string;
  fields?: Record<string, { oldValue?: unknown; newValue?: unknown }>;
}

export interface StatesInput {
  /** Type and state of the item now. */
  type: string;
  state: string;
  /** The state change date (`STATE_CHANGE_DATE`) and `System.CreatedDate` of the item now. */
  stateChangedAt?: string;
  createdAt?: string;
  /** Updates read, in any order; undefined while unread or when the read failed. */
  updates?: readonly StateUpdate[];
  model: ProcessModel;
  /** `romeo-azdo.resolvedCountsAsDone`. */
  resolvedCountsAsDone?: boolean;
  days: readonly AxisDay[];
  now: Date;
  /** Publication of the first pull request of the item (ms): InProgress after it is "In review". */
  reviewSince?: number;
}

export interface StatesResult {
  spans: Span[];
  marks: Mark[];
  /** The spans come from the state change date, not from the history. */
  approximate: boolean;
}

interface Step {
  at: number;
  state: string;
  who?: string;
  when: string;
}

const STATE = "System.State";
const CHANGED = "System.ChangedDate";

const text = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

const time = (iso: string | undefined): number | undefined => {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? undefined : t;
};

/** The state changes of the history, oldest first. */
function steps(updates: readonly StateUpdate[]): Step[] {
  const out: Step[] = [];
  for (const u of [...updates].sort((a, b) => a.rev - b.rev)) {
    const state = text(u.fields?.[STATE]?.newValue);
    if (!state) continue;
    // The latest revision has `revisedDate` 9999-01-01 (API-WI-19): its own ChangedDate is the real one.
    const changed = text(u.fields?.[CHANGED]?.newValue);
    const stated = text(u.revisedDate);
    const when = stated && !stated.startsWith("9999") ? stated : (changed ?? stated);
    const at = time(when);
    if (at === undefined || !when) continue;
    out.push({
      at,
      state,
      when,
      ...(u.revisedBy?.displayName ? { who: u.revisedBy.displayName } : {}),
    });
  }
  return out;
}

const day = (iso: string): string => iso.slice(0, 10);

export function stateSpans(input: StatesInput): StatesResult {
  const { model, type, days } = input;
  const nowMs = input.now.getTime();
  const pos = (ms: number): number => axisPosition(ms, days);

  let list: Step[] = input.updates ? steps(input.updates) : [];
  let approximate = false;
  if (!list.length) {
    // No history: the state now since its change date (or the creation), approximate (US1-4).
    const when = input.stateChangedAt ?? input.createdAt;
    const at = time(when);
    if (at === undefined || !when) return { spans: [], marks: [], approximate: true };
    list = [{ at, state: input.state, when }];
    approximate = true;
  }

  const spans: Span[] = [];
  const marks: Mark[] = [];
  list.forEach((step, i) => {
    const end = list[i + 1]?.at ?? nowMs;
    const category = classify(model, type, step.state, {
      resolvedCountsAsDone: input.resolvedCountsAsDone === true,
    });
    if (category === "Completed" || category === "Removed") {
      marks.push({
        at: pos(step.at),
        kind: "finish",
        ...(category === "Completed" ? { tone: "ok" as const } : {}),
        count: 1,
        tooltip: [step.state, day(step.when), ...(step.who ? [step.who] : [])],
      });
      return;
    }
    const hexColour = hex(stateInfo(model, type, step.state)?.color);
    const review = input.reviewSince;
    if (category === "InProgress" && review !== undefined && review < end) {
      // After a PR was published the item is in review (generalised TIMELINE-36), by category.
      const cut = Math.max(review, step.at);
      if (cut > step.at && pos(cut) > pos(step.at))
        spans.push({
          from: pos(step.at),
          to: pos(cut),
          kind: "state",
          label: step.state,
          ...(hexColour ? { colour: hexColour } : {}),
          ...(approximate ? { approximate: true } : {}),
        });
      if (pos(end) > pos(cut))
        spans.push({
          from: pos(cut),
          to: pos(end),
          kind: "state",
          label: "In review",
          dashed: true,
          ...(hexColour ? { colour: hexColour } : {}),
          ...(approximate ? { approximate: true } : {}),
        });
      return;
    }
    const from = pos(step.at);
    const to = pos(Math.max(end, step.at));
    if (to <= from) return;
    spans.push({
      from,
      to,
      kind: "state",
      label: step.state,
      ...(category === "Proposed" ? notStartedLook(model, type, step.state) : {}),
      ...(hexColour && (category === "InProgress" || category === "Resolved")
        ? { colour: hexColour }
        : {}),
      ...(approximate ? { approximate: true } : {}),
    });
  });
  return { spans, marks, approximate };
}

/** When a task was first activated (InProgress) and closed (Completed), from its updates, by category. */
export function taskTimes(
  updates: readonly StateUpdate[] | undefined,
  type: string,
  model: ProcessModel,
  options?: ClassifyOptions,
): { activatedAt?: number; closedAt?: number } {
  const out: { activatedAt?: number; closedAt?: number } = {};
  for (const s of updates ? steps(updates) : []) {
    const category = classify(model, type, s.state, options);
    if (category === "InProgress" && out.activatedAt === undefined) out.activatedAt = s.at;
    if (category === "Completed") out.closedAt = s.at;
  }
  return out;
}
