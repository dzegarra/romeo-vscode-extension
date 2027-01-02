// The Suggestions of the Release planner on the host (043): the list worked out from what is held (no request),
// the exact writes and the preview of the option picked, and Apply. The writes are the ones of the equivalent drag,
// planned and written by `PlannerWriter`, which stays the only place that writes. No `vscode` import.

import { dayOfDate, type Day } from "../core/planner/dates";
import { findSuggestions } from "../core/planner/suggestions/find";
import {
  dismiss,
  isDismissed,
  pruneLog,
  readLog,
  recordApplied,
  statsOf,
} from "../core/planner/suggestions/log";
import { LoadBook } from "../core/planner/suggestions/loadBook";
import type {
  DismissVerdict,
  Suggestion,
  SuggestionEdit,
  SuggestionKind,
  SuggestionLoad,
  SuggestionLog,
  SuggestionMeter,
  SuggestionSecondary,
} from "../core/planner/suggestions/types";
import type { Meter } from "../core/planner/people/load";
import { samePath } from "../core/sprints/paths";
import type { CapacityData, PlanSnapshot, PlannerHostMessage } from "../webview/plannerProtocol";
import type { LoadedPlan, SuggestionFamily } from "./plannerStore";
import {
  planSprints,
  releaseKeyOf,
  writeSignature,
  type PlannedWrite,
  type PlannerWriter,
  type Refusal,
} from "./plannerWriter";
import type { Storage } from "./timelineStore";

/** The dismissals and applied dates (FR-016), by release key, beside the change log. */
export const SUGGESTIONS_KEY = "romeo-azdo.planner.suggestions";

const GONE = "That suggestion is not in the list any more.";
const NOT_ON_PLAN = "That sprint is not on the plan: refresh it.";
const WAIT = "Wait for the current move to finish.";
const FAILED = "Not everything was written: see Changes.";

type SuggestionsMessage = Extract<PlannerHostMessage, { type: "suggestions" }>;
type PlanMessage = Extract<PlannerHostMessage, { type: "suggestionPlan" }>;
type Answer = Omit<PlanMessage, "type" | "key" | "option" | "seq">;

/** What the split and move dialogs of 041 (FR-008, FR-009) hang on. */
export interface SuggestionHooks {
  secondary?: (secondary: SuggestionSecondary) => void;
}

export interface PlannerSuggestionsDeps {
  /** The plan on screen. */
  plan: () => LoadedPlan | undefined;
  capacity: () => CapacityData | undefined;
  capacityLoading: () => boolean;
  /** The last capacity read in estimate units failed (`PlannerStore.capacityFailed`). */
  capacityFailed?: () => boolean;
  /** What the Parent kind reads (`PlannerStore.suggestionFamily`). */
  family?: () => SuggestionFamily;
  writer: Pick<
    PlannerWriter,
    "planDrop" | "planAssignDrop" | "planOnFeature" | "planParentFix" | "hold" | "writePlan"
  >;
  /** The plan as it would be with the edits (`PlannerStore.preview`). */
  preview: (edits: readonly SuggestionEdit[]) => PlanSnapshot | undefined;
  /** The day work must end by in the release on screen (043/FR-010). */
  workEndsBy?: () => Day | undefined;
  post: (message: PlannerHostMessage) => void;
  /** Where the change log is kept (`globalState`). */
  storage: Storage;
  hooks?: SuggestionHooks;
  today?: () => Day;
  now?: () => number;
}

interface Held {
  plan: LoadedPlan;
  capacity: CapacityData | undefined;
  today: Day;
  family: SuggestionFamily["input"];
  workEndsBy: Day | undefined;
  /** The stored log of the release, as it was read. */
  log: unknown;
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
      stats: statsOf(readLog(this.storedLog()), this.now()),
      reading: this.deps.capacityLoading() || this.deps.family?.().reading === true,
      unread: this.unread(),
    };
  }

  /** The kinds whose reads failed; what an earlier read still gives is not one of them. */
  private unread(): SuggestionKind[] {
    const failed = !this.deps.capacityLoading() && this.deps.capacityFailed?.() === true;
    const unread: SuggestionKind[] = [];
    if (failed && this.deps.capacity()?.mode !== "pbiEstimates") unread.push("capacity");
    if (this.deps.family?.().failed) unread.push("parent");
    return unread;
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private logs(): Record<string, unknown> {
    const all = this.deps.storage.get<unknown>(SUGGESTIONS_KEY);
    return typeof all === "object" && all !== null ? (all as Record<string, unknown>) : {};
  }

  /** What is stored for the release on screen, unread. */
  private storedLog(): unknown {
    const release = this.deps.plan()?.release;
    return release ? this.logs()[releaseKeyOf(release)] : undefined;
  }

  private async saveLog(key: string, change: (log: SuggestionLog) => SuggestionLog): Promise<void> {
    const all = this.logs();
    const log = pruneLog(change(readLog(all[key])), this.now());
    await this.deps.storage.update(SUGGESTIONS_KEY, { ...all, [key]: log });
  }

  private postList(): void {
    const message = this.message();
    if (message) this.deps.post(message);
  }

  /** Worked out again only when the plan, capacity, children read, end date, day or log changed (FR-001). */
  private list(): Suggestion[] | undefined {
    const plan = this.deps.plan();
    if (!plan) return undefined;
    const capacity = this.deps.capacity();
    const today = (this.deps.today ?? (() => dayOfDate(new Date())))();
    const family = this.deps.family?.().input;
    const workEndsBy = this.deps.workEndsBy?.();
    const stored = this.storedLog();
    const held = this.held;
    if (
      held &&
      held.plan === plan &&
      held.capacity === capacity &&
      held.today === today &&
      held.family === family &&
      held.workEndsBy === workEndsBy &&
      held.log === stored
    )
      return held.items;
    const sprints = planSprints(plan);
    const load = LoadBook.of(capacity, sprints, today);
    const unit = capacity?.units?.estimate.short;
    const log = readLog(stored);
    const items = findSuggestions({
      hidden: (card) => isDismissed(log, card),
      items: plan.model.items,
      sprints,
      today,
      ...(load ? { load } : {}),
      ...(capacity?.itemActivities ? { itemActivities: capacity.itemActivities } : {}),
      ...(capacity?.people ? { people: capacity.people } : {}),
      ...(unit ? { unit } : {}),
      ...(family ? { family } : {}),
      ...(workEndsBy === undefined ? {} : { workEndsBy }),
      dates: {
        setting: plan.dateFields,
        typeFields: plan.typeFieldTypes,
        range: plan.model.range,
      },
    });
    this.held = { plan, capacity, today, family, workEndsBy, log: stored, items };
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
        return this.deps.writer.planAssignDrop([edit.id], edit.person);
      case "teamValue":
      case "toParentIteration":
        return this.deps.writer.planParentFix(edit);
      case "reparent": {
        // Each item in its own lane.
        const items = this.deps.plan()?.model.items ?? [];
        return this.deps.writer.planOnFeature(
          edit.ids,
          edit.partId,
          (id) => items.find((i) => i.id === id)?.team,
        );
      }
    }
  }

  /** What the card lists for a fresh plan, with the board as it would be. */
  private answerOf(edit: SuggestionEdit, planned: Refusal | PlannedWrite): Answer {
    if ("refusal" in planned) return { lines: [], refusal: planned.refusal };
    const dialog = (planned.plan as { dialog?: { lines: PlanMessage["lines"] } }).dialog;
    const preview = this.deps.preview([edit]);
    const loads = edit.type === "assign" ? this.loadsOf(edit.id, edit.person) : [];
    return {
      lines: dialog?.lines ?? [],
      ...(loads.length > 0 ? { loads } : {}),
      signature: writeSignature(planned.plan),
      ...(preview ? { preview } : {}),
    };
  }

  /** The meters of who has the item and of who would take it, in its sprint, before and after (FR-013). */
  private loadsOf(id: number, person: string): SuggestionLoad[] {
    const plan = this.deps.plan();
    const capacity = this.deps.capacity();
    const item = plan?.model.items.find((i) => i.id === id);
    if (!plan || !item?.team) return [];
    const today = (this.deps.today ?? (() => dayOfDate(new Date())))();
    const book = LoadBook.of(capacity, planSprints(plan), today);
    if (!book) return [];
    const { team, iterationPath } = item;
    const unit = capacity?.units?.estimate.short;
    const meter = (m: Meter): SuggestionMeter => ({
      planned: Math.round((m.inProgress + m.notStarted) * 10) / 10,
      done: m.done,
      inProgress: m.inProgress,
      capacity: m.capacity ?? 0,
      ...(unit ? { unit } : {}),
    });
    const nameOf = (key: string): string =>
      capacity?.people?.find((p) => p.key === key)?.name ??
      plan.model.items.find((i) => i.assignee?.key === key)?.assignee?.name ??
      key;
    return [item.assignee?.key, person].flatMap((key) => {
      if (key === undefined) return [];
      const before = book.meterAfter(key, team, iterationPath);
      const after = book.meterAfter(key, team, iterationPath, [{ id, person }]);
      return before && after
        ? [{ name: nameOf(key), before: meter(before), after: meter(after) }]
        : [];
    });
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
    // The release of the card: the plan on screen may be another one once the write is over.
    const shown = this.deps.plan()?.release;
    const outcome = await this.deps.writer.writePlan(
      planned,
      signature,
      `Suggestion: ${lowerFirst(planned.plan.title)}`,
    );
    switch (outcome.status) {
      case "written": {
        const at = this.now();
        if (shown) await this.saveLog(releaseKeyOf(shown), (log) => recordApplied(log, at));
        this.deps.post({ type: "suggestionApplied", key, group: outcome.group, at });
        // The list of the reload went out before this one was counted.
        return this.postList();
      }
      case "failed":
        return this.answer(key, option, seq, { lines: [], refusal: FAILED });
      case "refused":
        return this.answer(key, option, seq, { lines: [], refusal: outcome.refusal });
      case "changed":
        return this.answer(key, option, seq, { ...this.answerOf(edit, planned), changed: true });
    }
  }

  /** "Not now" or "Wrong" (FR-016): the card leaves at once, with no request (FR-018). */
  async dismiss(key: string, verdict: DismissVerdict): Promise<void> {
    const release = this.deps.plan()?.release;
    const suggestion = this.find(key);
    if (!release || !suggestion) return;
    await this.saveLog(releaseKeyOf(release), (log) =>
      dismiss(log, suggestion, verdict, this.now()),
    );
    this.postList();
  }

  secondary(key: string): void {
    const secondary = this.find(key)?.secondary;
    if (secondary) this.deps.hooks?.secondary?.(secondary);
  }
}
