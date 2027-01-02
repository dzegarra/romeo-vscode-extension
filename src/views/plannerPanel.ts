import type { WorkingHours } from "../core/board/timeScale";
// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (034)
import type { TeamPalette } from "../core/cards/teamColors";
import type { ProjectCapacity } from "../core/planner/people/settings";
import type { SharedBase as WriteBase } from "../core/planner/people/sharedWrite";
import { Emitter } from "../core/emitter";
import type { FilterFieldsMessage } from "../core/find/filterFields";
import type { CalendarStore } from "../store/calendarStore";
import { dayToIso } from "../core/planner/dates";
import { EditLock } from "../core/planner/lock";
import {
  addEdit,
  checkLinkEnds,
  checkNewLink,
  convertEdit,
  endsOf,
  linkOffers,
  sameLink,
  type LinkEdit,
  type LinkItem,
  type LinkKind,
} from "../core/planner/linkEdits";
import type { Release, ReleaseNode } from "../core/planner/release";
import { boardLevelOf, notOnBoardText, showsChain, type ShowTarget } from "../core/planner/show";
import type { ReleaseChoices } from "../core/planner/releaseMove";
import type { DismissVerdict } from "../core/planner/suggestions/types";
import type { PlannerOptions, PlannerState, PlannerStore } from "../store/plannerStore";
import { PageChannel } from "./pageChannel";
import { samePath } from "../core/sprints/paths";
import type { ViewMeasures } from "./viewMeasures";
import {
  applySharedProblem,
  parsePlannerMessage,
  type CalendarData,
  type CapacityData,
  type ChangeGroup,
  type Day,
  type PlanOptionValues,
  type PlanSnapshot,
  type PlannerHostMessage,
  type PlannerModel,
  type PlannerMessage,
  type SharedEdits,
  type SprintEntry,
} from "../webview/plannerProtocol";

// The Release planner's panel (032): ONE reused editor tab, opened by `romeo-azdo.planner.open`. It
// does not import `vscode` (unit-tested in Node); `plannerPanelHost.ts` supplies the real
// `WebviewPanel`. The page asks for the plan with `ready` each time it is created (a hidden page is
// destroyed). Every page message is validated here. The lock (PLANNER-69) lives here: the page can
// only ask for it, and a write message is refused while locked, whatever the page sends.

export interface Disposable {
  dispose(): void;
}

type Event<T> = (listener: (value: T) => void) => Disposable;

/** The part of `vscode.WebviewPanel` the panel uses. */
export interface PlannerPanelLike {
  readonly visible: boolean;
  readonly webview: {
    postMessage(message: PlannerHostMessage): PromiseLike<boolean> | boolean;
    onDidReceiveMessage: Event<unknown>;
  };
  onDidChangeViewState: Event<unknown>;
  onDidDispose: Event<void>;
  reveal(): void;
  dispose(): void;
}

/**
 * The messages that change Azure DevOps (and the pick of a release target, 041): refused while locked, and a use
 * of the lock.
 */
export type PlannerWrite = Extract<
  PlannerMessage,
  {
    type:
      | "drop"
      | "dropFeature"
      | "dropOnFeature"
      | "dropSeveral"
      | "assignDrop"
      | "assignWrite"
      | "estimateWrite"
      | "linkWrite"
      | "confirmMove"
      | "openSprints"
      | "createSprints"
      | "undo"
      | "syncDates"
      | "confirmSync"
      | "writeShared"
      | "releaseTarget"
      | "confirmRelease"
      | "retryRelease"
      | "applySuggestion";
  }
>;
/** What reaches the handlers: the page's own `ready`, `lock` and `unlock` stay in the panel. */
export type PlannerRouted = Exclude<PlannerMessage, { type: "ready" | "lock" | "unlock" }>;

export const isWrite = (m: PlannerMessage): m is PlannerWrite =>
  m.type === "drop" ||
  m.type === "dropFeature" ||
  m.type === "dropOnFeature" ||
  m.type === "dropSeveral" ||
  m.type === "assignDrop" ||
  m.type === "assignWrite" ||
  m.type === "estimateWrite" ||
  m.type === "linkWrite" ||
  m.type === "confirmMove" ||
  m.type === "openSprints" ||
  m.type === "createSprints" ||
  m.type === "undo" ||
  m.type === "syncDates" ||
  m.type === "confirmSync" ||
  m.type === "writeShared" ||
  m.type === "releaseTarget" ||
  m.type === "confirmRelease" ||
  m.type === "retryRelease" ||
  m.type === "applySuggestion";

/** The user's calendar (061), for the Capacity planner's panel. */
export interface PlannerCalendar {
  store: Pick<CalendarStore, "state" | "read" | "ignore" | "restore" | "onDidChange">;
  /** The person key of the signed-in user, as the capacities have it. */
  me: () => string | undefined;
  /** Runs the Connect command. */
  connect: () => void;
}

export interface PlannerPanelDeps {
  /** Only the Capacity planner has it: without it the calendar messages do nothing. */
  calendar?: PlannerCalendar;
  createPanel: () => PlannerPanelLike;
  /** What the page draws now. */
  plan: () => PlanSnapshot | undefined;
  loading: () => boolean;
  /** The footer line: what loads and what was left out. */
  footer?: () => string | undefined;
  /** The saved page options, sent with the plan (the header and the options panel show them). */
  options?: () => PlanOptionValues | undefined;
  /** The teams that could not be read, sent with the plan (PLANNER-191). */
  unread?: () => { team: string; reason: string }[] | undefined;
  /** The day work must end by in the release on screen (043/FR-010), sent with the plan. */
  workEndsBy?: () => Day | undefined;
  /** The Epic colours the user chose, sent with the plan. */
  epicColours?: () => Record<string, string> | undefined;
  /** The one team palette, sent with the plan. */
  teamPalette?: () => TeamPalette | undefined;
  /** The change log of the release on screen, sent with the plan. */
  changes?: () => ChangeGroup[] | undefined;
  /** The working hours of the Now line, sent with the plan. */
  workingHours?: () => WorkingHours | undefined;
  /** `romeo-azdo.planner.dateFields` names a field (033): sent with the plan. */
  dateFields?: () => boolean;
  /** The date mismatches of the plan on screen (033/FR-004); sent after each plan. */
  dateMismatches?: () => Promise<PlannerHostMessage | undefined>;
  /** The options panel notes of the date fields (033 T012), sent with the plan. */
  dateFieldProblems?: () => string[] | undefined;
  /** What People and the drawer draw (035/FR-023); undefined until the page asked for it. */
  capacity?: () => CapacityData | undefined;
  /** The Suggestions of the plan on screen (043); only the Release planner's. */
  suggestions?: () => PlannerHostMessage | undefined;
  /** What More filters… offers (062); undefined until a page asked. */
  filterFields?: () => FilterFieldsMessage | undefined;
  /** The capacity read is running (the Capacity planner's footer is busy meanwhile). */
  capacityLoading?: () => boolean;
  error: () => string | undefined;
  /** `romeo-azdo.planner.lockAfterMinutes`, read at each unlock or use. */
  lockAfterMinutes: () => number;
  /** The plan locked (Done, idle, hidden or closed): once per change, not when already locked. */
  onLocked?: () => void;
  /** A validated page message other than `ready`, `lock` and `unlock`; writes only while unlocked. */
  onMessage?: (message: PlannerRouted) => void;
  /** Opening on an item (042/FR-014 to FR-016): only the Release planner's. */
  show?: Pick<PlannerStore, "readTarget" | "releaseFor" | "chooseRelease">;
  /** A line for the user (PLANNER-157). */
  notice?: (text: string) => void;
  now?: () => number;
  /** The collector of "Developer: measure views" (037); absent: nothing is measured. */
  measures?: ViewMeasures;
}

/** How long a hidden or closed panel still takes the capacity edit its page sends as it goes (059/FR-008). */
const LAST_EDIT_MS = 2000;

/**
 * Two panels share one writer (035): which of them asked for the action it holds, so that only that panel's lock
 * closes the dialog that waits (059/FR-010). A request made while the writer is busy is refused and owns nothing.
 */
export function dialogOwner<T>(writer: { readonly busy: boolean; cancel(): void }) {
  let owner: T | undefined;
  return {
    /** The panel of the write that runs or waits: a refused one does not take its place. */
    get current(): T | undefined {
      return owner;
    },
    asked(from: T): void {
      if (!writer.busy) owner = from;
    },
    locked(from: T): void {
      if (owner === from) writer.cancel();
    },
  };
}

export class PlannerPanel implements Disposable {
  private panel: PlannerPanelLike | undefined;
  private ready = false;
  /** The plan's numbered path to the page (037); one per open panel. */
  private channel: PageChannel | undefined;
  private subscriptions: Disposable[] = [];
  /** The item to show once the page has a plan; `target` once it was read. */
  private pending: { id: number; target?: ShowTarget; read?: true; busy?: true } | undefined;
  private mismatchSeq = 0;
  private calendarSeq = 0;
  /** The last `calendar` sent knew the user: a page ready before the sign-in gets it again with the capacities. */
  private calendarKnewMe = false;
  /** Until then a `writeShared` is accepted while locked: the panel was unlocked when it was hidden. */
  private lastEditUntil = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly editLock = new EditLock(undefined, () => this.now());
  private readonly visibleEmitter = new Emitter<boolean>();
  /** Fires when the panel shows or hides (or closes: false); the store reads only while shown. */
  readonly onDidChangeVisible = this.visibleEmitter.event;

  constructor(private readonly deps: PlannerPanelDeps) {}

  get visible(): boolean {
    return this.panel?.visible ?? false;
  }

  get isOpen(): boolean {
    return this.panel !== undefined;
  }

  get locked(): boolean {
    return this.editLock.locked;
  }

  /** A use of the lock from outside the page (a menu command): false while locked or closed, nothing restarts. */
  use(): boolean {
    if (!this.panel || this.locked) return false;
    this.arm(false);
    return true;
  }

  /** Shows the one tab (created once, then brought forward); `id`: an item to show on the board. */
  open(id?: number): void {
    if (id !== undefined) this.pending = { id };
    if (this.panel) {
      this.panel.reveal();
      this.checkPending();
      return;
    }
    const panel = this.deps.createPanel();
    this.panel = panel;
    this.ready = false;
    // Not in `subscriptions`: the last capacity edit may arrive after the tab closed (the webview releases it).
    panel.webview.onDidReceiveMessage((raw) => this.receive(raw));
    this.channel = new PageChannel({
      post: (m) => void panel.webview.postMessage(m),
      isVisible: () => this.ready && panel.visible,
      ...(this.deps.measures ? { measure: { view: "planner", measures: this.deps.measures } } : {}),
    });
    this.subscriptions = [
      panel.onDidChangeViewState(() => {
        // A hidden page is destroyed (no retained context): its `ready` comes again when shown.
        if (!panel.visible) {
          this.ready = false;
          this.lockOnLeave();
        }
        this.visibleEmitter.fire(panel.visible);
      }),
      panel.onDidDispose(() => this.closed()),
    ];
    const calendar = this.deps.calendar;
    if (calendar)
      this.subscriptions.push(calendar.store.onDidChange(() => void this.sendCalendar()));
    this.visibleEmitter.fire(panel.visible);
  }

  /** Posts the state: loading, then the plan or the error (a load finished or failed). */
  update(): void {
    this.post({ type: "loading", loading: this.deps.loading() });
    const buildStart = performance.now();
    const plan = this.deps.plan();
    if (plan) {
      const footer = this.deps.footer?.();
      const options = this.deps.options?.();
      const epicColours = this.deps.epicColours?.();
      const teamPalette = this.deps.teamPalette?.();
      const workEndsBy = this.deps.workEndsBy?.();
      const unread = this.deps.unread?.();
      const dateFields = this.deps.dateFields?.() ?? false;
      const problems = this.deps.dateFieldProblems?.() ?? [];
      const workingHours = this.deps.workingHours?.();
      const model: PlannerModel = {
        plan,
        ...(workingHours ? { workingHours } : {}),
        ...(footer ? { footer } : {}),
        ...(plan.release ? { releaseLabel: releaseLabel(plan.release) } : {}),
        ...(options ? { options } : {}),
        ...(epicColours ? { epicColours } : {}),
        ...(teamPalette ? { teamPalette } : {}),
        ...(workEndsBy === undefined ? {} : { workEndsBy }),
        ...(unread && unread.length > 0 ? { unread } : {}),
        ...(dateFields ? { dateFields: true } : {}),
        ...(problems.length > 0 ? { dateFieldProblems: problems } : {}),
      };
      this.channel?.send(model, performance.now() - buildStart);
      if (dateFields && !this.deps.loading()) void this.sendMismatches();
    }
    if (this.deps.capacityLoading?.()) this.sendCapacityLoading();
    this.sendCapacity();
    this.sendSuggestions();
    const changes = this.deps.changes?.();
    if (changes) this.post({ type: "changes", groups: changes });
    const error = this.deps.error();
    if (error) this.post({ type: "error", message: error });
    this.checkPending();
  }

  /** Tells the page that the capacity read started or ended (only when the host tracks it). */
  sendCapacityLoading(): void {
    if (this.deps.capacityLoading)
      this.post({ type: "capacityLoading", loading: this.deps.capacityLoading() });
  }

  /** The Suggestions list (043): worked out only for a page that is there to take it. */
  sendSuggestions(): void {
    if (!this.ready || !this.visible) return;
    const message = this.deps.suggestions?.();
    if (message) this.post(message);
  }

  /** What More filters… offers, when a page asked (062). */
  sendFilterFields(): void {
    const message = this.deps.filterFields?.();
    if (message) this.post(message);
  }

  /** The capacity reads, when the page asked for them (`capacityNeeded`) and they arrived. */
  sendCapacity(): void {
    const capacity = this.deps.capacity?.();
    if (capacity) {
      this.post({ type: "capacity", ...capacity });
      if (!this.calendarKnewMe) void this.sendCalendar();
    }
  }

  /** The mismatch list after a plan; an older answer than the last asked is dropped. */
  private async sendMismatches(): Promise<void> {
    const seq = ++this.mismatchSeq;
    const message = await this.deps.dateMismatches?.().catch(() => undefined);
    if (message && seq === this.mismatchSeq) this.post(message);
  }

  /** Posts messages other than the plan (pending ids, progress, changes). */
  send(message: PlannerHostMessage): void {
    this.post(message);
    if (message.type === "sharedData") void this.sendCalendar();
  }

  dispose(): void {
    const panel = this.panel;
    this.closed();
    panel?.dispose();
    this.visibleEmitter.dispose();
  }

  /** The calendar's state (061), never the link; an older answer than the last asked is dropped. */
  private async sendCalendar(): Promise<void> {
    const calendar = this.deps.calendar;
    if (!calendar) return;
    const seq = ++this.calendarSeq;
    const state = await calendar.store.state().catch(() => undefined);
    if (!state || seq !== this.calendarSeq) return;
    const me = calendar.me();
    let data: CalendarData;
    // With no key there is no row of the user's: "not connected" without `me` shows nothing.
    if (!me) data = { connected: false };
    else if (!state.connected) data = { connected: false, me };
    else {
      const { days, ignored, readAt, failed } = state;
      data = { connected: true, me, days, ignored, readAt, failed };
    }
    this.post({ type: "calendar", ...data });
    this.calendarKnewMe = me !== undefined;
  }

  /** Reads the calendar while the page is on screen (061/FR-011); the store says when it changed. */
  private readCalendar(force: boolean): void {
    if (!this.panel?.visible) return;
    void this.deps.calendar?.store.read(force).catch(() => undefined);
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private post(message: PlannerHostMessage): void {
    if (!this.panel || !this.ready || !this.panel.visible) return;
    void this.panel.webview.postMessage(message);
  }

  private postLock(): void {
    this.post({ type: "lockState", ...this.editLock.view() });
  }

  /** (Re)starts the idle countdown (a use of the lock, or the unlock itself) and tells the page. */
  private arm(unlock: boolean): void {
    if (this.timer) clearTimeout(this.timer);
    this.editLock.setMinutes(this.deps.lockAfterMinutes());
    if (unlock) this.editLock.unlock();
    else this.editLock.touch();
    this.postLock();
    this.schedule();
  }

  /** Wakes at the next change of the whole minutes left: posts them, or locks at the deadline. */
  private schedule(): void {
    const delay = this.editLock.msToNextMinute();
    if (delay === undefined) return;
    this.timer = setTimeout(() => {
      if (this.editLock.msToNextMinute() === 0) return this.lock();
      this.postLock();
      this.schedule();
    }, delay);
  }

  private lock(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    const wasUnlocked = !this.editLock.locked;
    this.editLock.lock();
    this.postLock();
    if (wasUnlocked) this.deps.onLocked?.();
  }

  /** Hidden or closed: locked at once, but the edit that waited in the page is still written (059/FR-008). */
  private lockOnLeave(): void {
    if (!this.locked) this.lastEditUntil = this.now() + LAST_EDIT_MS;
    this.lock();
  }

  /**
   * Shows the item asked for, once the page is there and no load runs: `focus` when the plan draws it, else it is
   * read, the release changes to its own, and a notice says why it is still not there (042/FR-014 to FR-016).
   */
  private checkPending(): void {
    const pending = this.pending;
    if (!pending || pending.busy || !this.ready || !this.visible || this.deps.loading()) return;
    const plan = this.deps.plan();
    if (plan === undefined && this.deps.error() === undefined) return;
    const id = pending.target?.id ?? pending.id;
    const level = plan && boardLevelOf(plan.items, id);
    if (level) {
      this.pending = undefined;
      this.post({ type: "focus", id, chain: showsChain(level) });
      return;
    }
    if (!pending.read && this.deps.show && plan) {
      void this.resolvePending(pending, this.deps.show);
      return;
    }
    this.pending = undefined;
    const { target } = pending;
    const releasable = !!target && this.deps.show?.releaseFor(target.iterationPath) !== undefined;
    this.deps.notice?.(notOnBoardText(id, target, releasable));
  }

  private async resolvePending(
    pending: NonNullable<PlannerPanel["pending"]>,
    show: NonNullable<PlannerPanelDeps["show"]>,
  ): Promise<void> {
    pending.busy = true;
    try {
      const target = await show.readTarget(pending.id);
      if (this.pending !== pending) return; // another item was asked for, or the tab closed
      pending.read = true;
      if (!target) return;
      pending.target = target;
      const plan = this.deps.plan();
      // A release change helps only an item some team's lane could draw.
      if (!plan || boardLevelOf(plan.items, target.id)) return;
      if (target.removed || !target.planned || !target.owned) return;
      const release = show.releaseFor(target.iterationPath);
      const shown = plan.release;
      if (!release || release.kind !== "node") return;
      if (shown?.kind === "node" && samePath(shown.path, release.path)) return;
      await show.chooseRelease(release);
    } finally {
      delete pending.busy;
      if (this.pending === pending) this.checkPending();
    }
  }

  private receive(raw: unknown): void {
    // `resync` and `renders` belong to the page channel.
    if (
      typeof raw === "object" &&
      raw !== null &&
      this.channel?.intercept(raw as Record<string, unknown>)
    )
      return;
    const m = parsePlannerMessage(raw);
    if (!m) {
      // A refused write is answered: the page waits for an answer or an error (045, 051).
      const problem = applySharedProblem(raw);
      if (problem) this.post({ type: "error", message: `Save could not start: ${problem}.` });
      return;
    }
    if (m.type === "ready") {
      this.ready = true;
      this.lastEditUntil = 0; // a new page: the old one has sent what it had
      this.channel?.syncMeasure();
      this.postLock();
      this.update();
      // A page is created each time the tab is shown: this is also the read on coming back.
      void this.sendCalendar();
      this.readCalendar(false);
      return;
    }
    if (m.type === "lock") return this.lock();
    if (m.type === "unlock") {
      this.arm(true);
      return;
    }
    // The calendar's messages (061): no Azure DevOps write, so no lock.
    switch (m.type) {
      case "calendarConnect":
        return this.deps.calendar?.connect();
      case "calendarRetry":
        return this.readCalendar(true);
      case "calendarIgnore":
        return void this.deps.calendar?.store.ignore(m.days).catch(() => undefined);
      case "calendarRestore":
        return void this.deps.calendar?.store.restore(m.days).catch(() => undefined);
      case "refresh":
        this.readCalendar(true); // the plan is read again too, below
        break;
    }
    if (isWrite(m)) {
      // Neither unlocks nor restarts the idle time.
      if (m.type === "writeShared" && this.locked && this.now() < this.lastEditUntil)
        return this.deps.onMessage?.(m);
      if (this.locked) {
        this.postLock(); // the page learns it is locked; nothing is written
        return;
      }
      this.arm(false);
    }
    this.deps.onMessage?.(m);
  }

  private closed(): void {
    if (!this.panel) return;
    this.panel = undefined;
    this.ready = false;
    this.channel?.dispose();
    this.channel = undefined;
    this.pending = undefined;
    this.lockOnLeave();
    for (const s of this.subscriptions) s.dispose();
    this.subscriptions = [];
    this.visibleEmitter.fire(false);
  }
}

/** The release in words: a node's name, or the dates of a range. */
export const releaseLabel = (r: Release): string =>
  r.kind === "node"
    ? (r.path.split("\\").pop() ?? r.path)
    : `${dayToIso(r.start)} to ${dayToIso(r.end)}`;

/** The footer: what loads (release, teams, cards) and the teams left out (PLANNER-191). */
export function plannerFooter(state: PlannerState): string | undefined {
  const parts: string[] = [];
  const plan = state.plan;
  if (plan?.release) {
    const cards = plan.snapshot.items.filter((i) => i.level === "requirement" || i.level === "bug");
    parts.push(
      `${releaseLabel(plan.release)} \u00b7 ${cards.length} ${cards.length === 1 ? "item" : "items"}` +
        (plan.teams.length > 0 ? ` \u00b7 ${plan.teams.join(", ")}` : ""),
    );
  }
  if (state.unread.length > 0)
    parts.push(`Not read: ${state.unread.map((u) => `${u.team} (${u.reason})`).join("; ")}`);
  return parts.length > 0 ? parts.join(". ") : undefined;
}

/** What the write messages need from the writer (`store/plannerWriter.ts`). */
export interface PlannerWriterLike {
  drop(id: number, lane: string, day: Day): Promise<void>;
  dropFeature?(featureId: number, lane: string, grabDay: Day, day: Day): Promise<void>;
  dropOnFeature?(ids: readonly number[], featureId: number, lane: string): Promise<void>;
  dropSeveral?(ids: readonly number[], day: Day): Promise<void>;
  /** Cards given to a person and/or a sprint (035/FR-015): asks with the move dialog; `confirm` writes. */
  assignDrop?(ids: readonly number[], person?: string, sprint?: string): Promise<void>;
  /** The estimate of a card (035/FR-016); `null` empties it. */
  writeEstimate?(id: number, value: number | null): Promise<void>;
  confirm(): Promise<void>;
  cancel(): void;
  undo(group: string): Promise<void>;
  /** A link edit (034); the writer checks it again and reads the patched item fresh. */
  writeLink?(edit: LinkEdit): Promise<void>;
  syncDates?(): Promise<void>;
  confirmSync?(): Promise<void>;
  cancelSync?(): void;
}

/** What the Shared capacity messages need (`store/sharedCapacity.ts`); the answers are posted by it. */
export interface SharedCapacityLike {
  data(): Promise<void>;
  write(seq: number, edits: SharedEdits, base: WriteBase): Promise<void>;
  /** Whether the group holds capacity lines: its Undo is `undo`, not the writer's. */
  owns(groupId: string): boolean;
  undo(groupId: string): Promise<void>;
}

/** What the sprint messages need (`store/sprintCreator.ts`, 040); the answers are posted by it. */
export interface SprintCreatorLike {
  open(cadence: string, start: Day): Promise<void>;
  create(drafts: readonly SprintEntry[]): Promise<void>;
  cancel(): void;
}

/** What the release messages need (`store/releaseMover.ts`, 041); the answers are posted by it. */
export interface ReleaseMoverLike {
  target(path: string): Promise<void>;
  confirm(choices: ReleaseChoices, signature: string): Promise<void>;
  cancel(): void;
  retry(): Promise<void>;
}

/** What the Suggestions messages need (`store/plannerSuggestions.ts`, 043); the answers are posted by it. */
export interface SuggestionsLike {
  select(key: string, option: number, seq: number): Promise<void>;
  apply(key: string, option: number, signature: string): Promise<void>;
  dismiss(key: string, verdict: DismissVerdict): void | Promise<void>;
  secondary(key: string): void;
}

/** What the feature messages need from the editor (supplied by `plannerPanelHost.ts`). */
export interface PlannerFeatureDeps {
  store: Pick<
    PlannerStore,
    "state" | "chooseRelease" | "setOptions" | "refresh" | "setCapacityNeeded"
  > &
    Partial<
      Pick<
        PlannerStore,
        | "checkCapacity"
        | "ruleValues"
        | "unmatchedFor"
        | "readFilterTypes"
        | "askFilterFields"
        | "addFilterField"
        | "removeFilterField"
      >
    >;
  /** Writes `romeo-azdo.planner.capacity` for the current project (not an Azure DevOps write: no lock). */
  saveCapacity?: (value: ProjectCapacity) => PromiseLike<void> | void;
  /** The Release planner's button: opens the Capacity planner (035). */
  openCapacityPlanner?: () => void;
  /** A link to a section of the people-and-capacity guide, by anchor (047). */
  openGuide?: (anchor: string) => void;
  /** Sends a message to the page (the link card, errors). Absent: nothing is sent. */
  post?: (message: PlannerHostMessage) => void;
  /**
   * The menu: the nodes plus "Date range\u2026" and, with the release's range, "Work must end by\u2026" (043);
   * undefined when no release is picked.
   */
  pickRelease: (
    releases: readonly ReleaseNode[],
    current?: Release,
    range?: { start: Day; end: Day },
  ) => Promise<Release | undefined>;
  /** The writes of the page (drop, confirm, cancel, undo); absent: they are ignored. */
  writer?: PlannerWriterLike;
  /** Creating the projected sprints (040); absent: the messages are ignored. */
  sprints?: SprintCreatorLike;
  /** Moving to another release (041); absent: the messages are ignored. */
  releases?: ReleaseMoverLike;
  /** The Suggestions (043); absent: the messages are ignored. */
  suggestions?: SuggestionsLike;
  /** Shared capacity (045): the screen's data and Apply. Not the plan lock's: they are capacity writes. */
  shared?: SharedCapacityLike;
  setEpicColour: (id: number, colour: string) => PromiseLike<void> | void;
  openItem: (id: number) => PromiseLike<unknown> | void;
}

/**
 * The edit of a picked kind: a conversion (remove + add) when another link already joins the pair, else a new link
 * (034 plan, "Existing link of another kind"). The direction of an existing duplicate is not in the model: it is
 * taken as `duplicate` = the first end of the picked pair.
 */
function linkEditFor(items: readonly LinkItem[], link: LinkKind): LinkEdit {
  const [x, y] = endsOf(link);
  const ix = items.find((i) => i.id === x);
  const iy = items.find((i) => i.id === y);
  const existing: LinkKind[] = [];
  if (ix?.successorIds.includes(y) || iy?.predecessorIds.includes(x))
    existing.push({ kind: "dependency", first: x, then: y });
  if (ix?.predecessorIds.includes(y) || iy?.successorIds.includes(x))
    existing.push({ kind: "dependency", first: y, then: x });
  if (ix?.relatedIds?.includes(y) || iy?.relatedIds?.includes(x))
    existing.push({ kind: "related", a: Math.min(x, y), b: Math.max(x, y) });
  if (ix?.duplicateIds?.includes(y) || iy?.duplicateIds?.includes(x))
    existing.push({ kind: "duplicate", duplicate: x, of: y });
  const other = existing.find(
    (e) => !sameLink(e, link) && (e.kind !== link.kind || e.kind === "dependency"),
  );
  return other ? convertEdit(other, link) : addEdit(link);
}

/** The handler of the page's feature messages (writes go to the writer, which re-checks them). */
export function plannerFeatureHandler(
  deps: PlannerFeatureDeps,
): (message: PlannerRouted) => Promise<void> {
  return async (m) => {
    const { store } = deps;
    switch (m.type) {
      case "refresh":
        return store.refresh();
      case "selectSuggestion":
        return deps.suggestions?.select(m.key, m.option, m.seq);
      case "applySuggestion":
        return deps.suggestions?.apply(m.key, m.option, m.signature);
      case "dismissSuggestion":
        return deps.suggestions?.dismiss(m.key, m.verdict);
      case "suggestionSecondary":
        return deps.suggestions?.secondary(m.key);
      case "chooseRelease": {
        const plan = store.state.plan;
        const release = await deps.pickRelease(
          plan?.releases ?? [],
          plan?.release,
          plan?.model.range,
        );
        if (release) await store.chooseRelease(release);
        return;
      }
      case "setOptions": {
        const change: Partial<PlannerOptions> = {};
        for (const o of m.options) {
          if (o.name === "levels") change.levels = o.value;
          else if (o.name === "grouping") change.grouping = o.value;
          else if (o.name === "foldedActivities") change.foldedActivities = o.value;
          else if (o.name === "foldedPeople") change.foldedPeople = o.value;
          else if (o.name === "openMembers") change.openMembers = o.value;
          else change[o.name] = o.value;
        }
        return store.setOptions(change);
      }
      case "setEpicColour":
        await deps.setEpicColour(m.id, m.colour);
        return;
      case "openItem":
        await deps.openItem(m.id);
        return;
      case "capacityNeeded":
        store.setCapacityNeeded(m.visible);
        return;
      case "filterTypesNeeded":
        await store.readFilterTypes?.();
        return;
      case "filterFields":
        await store.askFilterFields?.();
        return;
      case "addFilterField":
        await store.addFilterField?.(m.ref);
        return;
      case "removeFilterField":
        store.removeFilterField?.(m.ref);
        return;
      case "openCapacityPlanner":
        deps.openCapacityPlanner?.();
        return;
      case "openGuide":
        deps.openGuide?.(m.anchor);
        return;
      case "ruleValues": {
        try {
          const values = (await store.ruleValues?.(m.source, m.field)) ?? [];
          deps.post?.({
            type: "ruleValues",
            source: m.source,
            ...(m.field ? { field: m.field } : {}),
            values,
          });
        } catch (e) {
          deps.post?.({
            type: "ruleValues",
            source: m.source,
            ...(m.field ? { field: m.field } : {}),
            error: e instanceof Error ? e.message : "The values could not be read.",
          });
        }
        return;
      }
      case "activityUnmatched": {
        let unmatched: number | undefined;
        try {
          unmatched = await store.unmatchedFor?.(m.rules);
        } catch {
          unmatched = undefined;
        }
        deps.post?.({
          type: "activityUnmatched",
          seq: m.seq,
          ...(unmatched === undefined ? {} : { unmatched }),
        });
        return;
      }
      case "capacitySettings": {
        const reason = await store.checkCapacity?.(m.value);
        if (reason) {
          deps.post?.({ type: "capacitySettingsResult", ok: false, reason });
          return;
        }
        try {
          await deps.saveCapacity?.(m.value);
          deps.post?.({ type: "capacitySettingsResult", ok: true });
        } catch (e) {
          deps.post?.({
            type: "capacitySettingsResult",
            ok: false,
            reason: e instanceof Error ? e.message : "The setting could not be saved.",
          });
        }
        return;
      }
      case "drop":
        return deps.writer?.drop(m.id, m.lane, m.day);
      case "dropFeature":
        return deps.writer?.dropFeature?.(m.featureId, m.lane, m.grabDay, m.day);
      case "dropOnFeature":
        return deps.writer?.dropOnFeature?.(m.ids, m.featureId, m.lane);
      case "dropSeveral":
        return deps.writer?.dropSeveral?.(m.ids, m.day);
      case "assignDrop":
        return deps.writer?.assignDrop?.(m.ids, m.person, m.sprint);
      case "assignWrite":
        return deps.writer?.confirm();
      case "estimateWrite":
        return deps.writer?.writeEstimate?.(m.id, m.value);
      case "linkDrop": {
        // Nothing is read from Azure DevOps: the offers come from the plan loaded (FR-008).
        const items = store.state.plan?.model.items ?? [];
        const ends = checkLinkEnds(items, m.from, m.to);
        if (!ends.ok) {
          deps.post?.({ type: "linkOffers", from: m.from, to: m.to, offers: null });
          deps.post?.({ type: "error", message: ends.reason });
          return;
        }
        deps.post?.({
          type: "linkOffers",
          from: m.from,
          to: m.to,
          offers: linkOffers(items, m.from, m.to),
        });
        return;
      }
      case "linkWrite": {
        const [x, y] = endsOf(m.link);
        const items = store.state.plan?.model.items ?? [];
        const edit = linkEditFor(items, m.link);
        const check = edit.remove ? checkLinkEnds(items, x, y) : checkNewLink(items, m.link);
        if (check.ok) await deps.writer?.writeLink?.(edit);
        else deps.post?.({ type: "error", message: check.reason });
        deps.post?.({ type: "linkOffers", from: x, to: y, offers: null });
        return;
      }
      case "cancelLink":
        return;
      case "confirmMove":
        return deps.writer?.confirm();
      case "cancelMove":
        deps.writer?.cancel();
        return;
      case "openSprints":
        return deps.sprints?.open(m.cadence, m.start);
      case "createSprints":
        return deps.sprints?.create(m.drafts);
      case "cancelSprints":
        deps.sprints?.cancel();
        return;
      case "releaseTarget":
        return deps.releases?.target(m.path);
      case "confirmRelease":
        return deps.releases?.confirm(m.choices, m.signature);
      case "cancelRelease":
        deps.releases?.cancel();
        return;
      case "retryRelease":
        return deps.releases?.retry();
      case "undo":
        if (deps.shared?.owns(m.group)) return deps.shared.undo(m.group);
        return deps.writer?.undo(m.group);
      case "sharedNeeded":
        return deps.shared?.data();
      case "writeShared":
        return deps.shared?.write(m.seq, m.edits, m.base);
      case "syncDates":
        return deps.writer?.syncDates?.();
      case "confirmSync":
        return deps.writer?.confirmSync?.();
      case "cancelSync":
        deps.writer?.cancelSync?.();
        return;
      default:
        return;
    }
  };
}
