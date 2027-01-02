// The Suggestions of the Release planner on the host (043): the list worked out from what is held (no request),
// the exact writes and the preview of the option picked, and Apply. The writes are the ones of the equivalent drag,
// planned and written by `PlannerWriter`, which stays the only place that writes. No `vscode` import.

import { dayOfDate, type Day } from "../core/planner/dates";
import { findSuggestions } from "../core/planner/suggestions/find";
import { LoadBook } from "../core/planner/suggestions/loadBook";
import type {
  DismissVerdict,
  Suggestion,
  SuggestionEdit,
  SuggestionSecondary,
  SuggestionStats,
} from "../core/planner/suggestions/types";
import { samePath } from "../core/sprints/paths";
import type { CapacityData, PlanSnapshot, PlannerHostMessage } from "../webview/plannerProtocol";
import type { LoadedPlan } from "./plannerStore";
import {
  planSprints,
  writeSignature,
  type PlannedWrite,
  type PlannerWriter,
  type Refusal,
} from "./plannerWriter";

const GONE = "That suggestion is not in the list any more.";
const NOT_ON_PLAN = "That sprint is not on the plan: refresh it.";
const NOT_AVAILABLE = "This change cannot be made from Suggestions yet.";
const WAIT = "Wait for the current move to finish.";
const FAILED = "Not everything was written: see Changes.";

const NO_STATS: SuggestionStats = { applied: 0, notNow: 0, wrong: 0 };

type SuggestionsMessage = Extract<PlannerHostMessage, { type: "suggestions" }>;
type PlanMessage = Extract<PlannerHostMessage, { type: "suggestionPlan" }>;
type Answer = Omit<PlanMessage, "type" | "key" | "option" | "seq">;

/** What the dismissals and the 30 days (FR-016) and the split and move dialogs (FR-008, FR-009) hang on. */
export interface SuggestionHooks {
  dismiss?: (suggestion: Suggestion, verdict: DismissVerdict) => void;
  secondary?: (secondary: SuggestionSecondary) => void;
  /** A suggestion whose group was written whole. */
  applied?: (suggestion: Suggestion, at: number) => void;
}

export interface PlannerSuggestionsDeps {
  /** The plan on screen. */
  plan: () => LoadedPlan | undefined;
  capacity: () => CapacityData | undefined;
  capacityLoading: () => boolean;
  writer: Pick<PlannerWriter, "planDrop" | "hold" | "writePlan">;
  /** The plan as it would be with the edits (`PlannerStore.preview`). */
  preview: (edits: readonly SuggestionEdit[]) => PlanSnapshot | undefined;
  post: (message: PlannerHostMessage) => void;
  hooks?: SuggestionHooks;
  today?: () => Day;
  now?: () => number;
}

interface Held {
  plan: LoadedPlan;
  capacity: CapacityData | undefined;
  today: Day;
  items: Suggestion[];
}

const lowerFirst = (text: string): string => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

export class PlannerSuggestions {
  private held: Held | undefined;
  /** The last option picked: the answers to its Apply carry its `seq`. */
  private picked: { key: string; option: number; seq: number } | undefined;

  constructor(private readonly deps: PlannerSuggestionsDeps) {}

  /** The list as it is now, for the page; undefined: no plan. */
  message(): SuggestionsMessage | undefined {
    const items = this.list();
    if (!items) return undefined;
    return {
      type: "suggestions",
      items,
      stats: NO_STATS,
      reading: this.deps.capacityLoading(),
      unread: [],
    };
  }

  /** Worked out again only when the plan, the capacity or the day changed (FR-001). */
  private list(): Suggestion[] | undefined {
    const plan = this.deps.plan();
    if (!plan) return undefined;
    const capacity = this.deps.capacity();
    const today = (this.deps.today ?? (() => dayOfDate(new Date())))();
    const held = this.held;
    if (held && held.plan === plan && held.capacity === capacity && held.today === today)
      return held.items;
    const sprints = planSprints(plan);
    const load = LoadBook.of(capacity, sprints, today);
    const unit = capacity?.units?.estimate.short;
    const items = findSuggestions({
      items: plan.model.items,
      sprints,
      today,
      ...(load ? { load } : {}),
      ...(capacity?.itemActivities ? { itemActivities: capacity.itemActivities } : {}),
      ...(unit ? { unit } : {}),
      dates: {
        setting: plan.dateFields,
        typeFields: plan.typeFieldTypes,
        range: plan.model.range,
      },
    });
    this.held = { plan, capacity, today, items };
    return items;
  }

  private find(key: string): Suggestion | undefined {
    return this.list()?.find((s) => s.key === key);
  }

  /** The writes of an edit, planned from fresh reads: GET only, nothing asked or written. */
  private async plan(edit: SuggestionEdit): Promise<Refusal | PlannedWrite> {
    switch (edit.type) {
      case "move": {
        const loaded = this.deps.plan();
        const lane = loaded?.snapshot.items.find((i) => i.id === edit.id)?.lane;
        const sprint =
          loaded &&
          planSprints(loaded).find(
            (s) => !s.projected && s.team === lane && samePath(s.path, edit.sprint),
          );
        if (!lane || !sprint) return { refusal: NOT_ON_PLAN };
        return this.deps.writer.planDrop(edit.id, lane, sprint.start);
      }
      case "assign":
      case "teamValue":
      case "toParentIteration":
      case "reparent":
        return { refusal: NOT_AVAILABLE };
    }
  }

  /** What the card lists for a fresh plan, with the board as it would be. */
  private answerOf(edit: SuggestionEdit, planned: Refusal | PlannedWrite): Answer {
    if ("refusal" in planned) return { lines: [], refusal: planned.refusal };
    const dialog = (planned.plan as { dialog?: { lines: PlanMessage["lines"] } }).dialog;
    const preview = this.deps.preview([edit]);
    return {
      lines: dialog?.lines ?? [],
      signature: writeSignature(planned.plan),
      ...(preview ? { preview } : {}),
    };
  }

  private answer(key: string, option: number, seq: number, answer: Answer): void {
    this.deps.post({ type: "suggestionPlan", key, option, seq, ...answer });
  }

  /** An option picked (FR-012, FR-018): its exact writes and preview. Allowed while locked. */
  async select(key: string, option: number, seq: number): Promise<void> {
    this.picked = { key, option, seq };
    const edit = this.find(key)?.options[option]?.edit;
    if (!edit) return this.answer(key, option, seq, { lines: [], refusal: GONE });
    const planned = await this.plan(edit);
    this.answer(key, option, seq, this.answerOf(edit, planned));
  }

  /**
   * Apply (FR-014): with the writer busy meanwhile, the writes are planned again and made only when they are the
   * ones of `signature`; else the card gets the new ones, marked `changed`. The lock is the panel's to check.
   */
  async apply(key: string, option: number, signature: string): Promise<void> {
    const picked = this.picked;
    const seq = picked?.key === key && picked.option === option ? picked.seq : 0;
    const release = this.deps.writer.hold();
    if (!release) return this.answer(key, option, seq, { lines: [], refusal: WAIT });
    let suggestion: Suggestion | undefined;
    let edit: SuggestionEdit | undefined;
    let planned: Refusal | PlannedWrite;
    try {
      suggestion = this.find(key);
      edit = suggestion?.options[option]?.edit;
      planned = edit ? await this.plan(edit) : { refusal: GONE };
    } finally {
      release();
    }
    // No await from here to `writePlan`, which takes the busy flag back at once.
    if (!suggestion || !edit || "refusal" in planned) {
      const refusal = "refusal" in planned ? planned.refusal : GONE;
      return this.answer(key, option, seq, { lines: [], refusal, changed: true });
    }
    if (writeSignature(planned.plan) !== signature) {
      return this.answer(key, option, seq, { ...this.answerOf(edit, planned), changed: true });
    }
    const outcome = await this.deps.writer.writePlan(
      planned,
      signature,
      `Suggestion: ${lowerFirst(planned.plan.title)}`,
    );
    switch (outcome.status) {
      case "written": {
        const at = (this.deps.now ?? Date.now)();
        this.deps.hooks?.applied?.(suggestion, at);
        return this.deps.post({ type: "suggestionApplied", key, group: outcome.group, at });
      }
      case "failed":
        return this.answer(key, option, seq, { lines: [], refusal: FAILED });
      case "refused":
        return this.answer(key, option, seq, { lines: [], refusal: outcome.refusal });
      case "changed":
        return this.answer(key, option, seq, { ...this.answerOf(edit, planned), changed: true });
    }
  }

  dismiss(key: string, verdict: DismissVerdict): void {
    const suggestion = this.find(key);
    if (suggestion) this.deps.hooks?.dismiss?.(suggestion, verdict);
  }

  secondary(key: string): void {
    const secondary = this.find(key)?.secondary;
    if (secondary) this.deps.hooks?.secondary?.(secondary);
  }
}
