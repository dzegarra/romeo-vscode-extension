import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Day } from "../../core/planner/dates.ts";
import { capacityUi, useCapacityUi } from "./capacityUiStore.ts";
import {
  NO_MEMBERSHIP_EDITS,
  takesPartIn,
  withJoin,
  withLeave,
  type JoinEdit,
  type LeaveEdit,
  type MembershipEdits,
} from "../../core/planner/people/participation.ts";
import {
  dragActivities,
  dragSteps,
  type CapacityPerson,
  removeActivity,
  repeatTargets,
  sameHours,
  sprintKey,
  stepActivity,
  type Hours,
  type RepeatSprint,
  type SharedEdits,
} from "../../core/planner/people/memberEdits.ts";
import { unitsOf } from "../../core/planner/people/units.ts";
import type { DayRange } from "../../core/team/daysOff.ts";
import type { BarAddress, BarEdits, RepeatPreview } from "../components/SharedCapacity/shared.ts";
import { keepShared } from "./stableModel.ts";
import type { SharedModel } from "../components/SharedCapacity/model.ts";
import type {
  CapacityData,
  PlannerHostMessage,
  PlannerMessage,
  PlanSnapshot,
  SharedData,
} from "../plannerProtocol.ts";
import type { SharedBase } from "../../core/planner/people/sharedWrite.ts";
import {
  toggleDaysOff,
  buildSharedModel,
  openWork,
  changeDaysOff,
  checkDaysOff,
  withMembership,
  removeDaysOff,
} from "./sharedBoard.ts";
import {
  daysOffKey,
  parseWriteKey,
  WriteQueue,
  writeKey,
  type Batch,
  type QueueItem,
} from "./writeQueue.ts";

type Send = (m: PlannerMessage) => void;

/** The release's last day and name from the plan: a range's end, or the last sprint of the node's cadences. */
export function releaseOf(plan: PlanSnapshot | undefined): { end: Day; name: string } | undefined {
  const release = plan?.release;
  if (!plan || !release) return undefined;
  if (release.kind === "range") return { end: release.end, name: "this release" };
  const ends = plan.cadences.flatMap((c) =>
    c.sprints.filter((s) => !s.projected).map((s) => s.end),
  );
  return {
    end: ends.length > 0 ? Math.max(...ends) : 0,
    name: release.path.split("\\").pop() ?? "this release",
  };
}

/** The write state of a bar or a person's days off (FR-012): writing is a quiet mark, the others are errors. */
export interface BarWrite {
  state: "writing" | "notSaved" | "conflict";
  /** Why: the host's reason for "not saved", or "Changed in Azure DevOps meanwhile". */
  message?: string;
}

export interface SharedCapacityState {
  /** `reading` until the host's `sharedData` arrives; `error` when the read failed. */
  state: "reading" | "ready" | "empty" | "error";
  model: SharedModel | undefined;
  /** The photo keys the host sent with the screen's data, by person key. */
  photos: Readonly<Record<string, string>> | undefined;
  /** Replaces the range at `index` of the person's list (an end dragged, new dates typed). */
  changeDaysOff: (personId: string, index: number, range: DayRange) => void;
  /** Writes the range to the person's teams that lack it, past days included (045/FR-011). */
  copyDaysOff: (personId: string, range: DayRange) => void;
  removeDaysOff: (personId: string, index: number) => void;
  /** Flips the given days (ISO) of the person: days off become working days and the other way round; one write. */
  toggleDaysOff: (personId: string, days: string[]) => void;
  /** What the adding row says about typed dates: end before start, parts beyond a team's last sprint. */
  checkDaysOff: (personId: string, range: DayRange) => { error?: string; beyond: string[] };
  /** The hours typed on the bars (FR-006, FR-007): shown at once, written when the pointer or the focus leaves the bar. */
  bars: BarEdits;
  /** The join and leave edits sent and not yet answered (the people popups show them meanwhile). */
  membership: MembershipEdits;
  /**
   * Adds a person to a team's sprint only, or from that sprint on (written at once). With `hours`, the join's first
   * sprint gets that list in the same message (a separate one would race the join and write nothing).
   */
  join: (edit: JoinEdit, hours?: Hours) => void;
  /** The person's entries go off the pages from that sprint on, or in that sprint only (written at once). */
  leave: (edit: LeaveEdit) => void;
  /**
   * Write states by key: a bar `person|teamId|sprintId` (`writeKey`), a person's days off `person|daysOff`
   * (`daysOffKey`). A key with no state is written or untouched.
   */
  writeStates: Readonly<Record<string, BarWrite>>;
  /** A write waits for its pause or runs ("Writing capacity…"). */
  writing: boolean;
  /** How many edits are "not saved" (the footer's count). */
  unsaved: number;
  /** The host's reason of the last failed write, for the footer; undefined when none is pending. */
  writeError: string | undefined;
  /** Writes the "not saved" edits again (needs Edit plan). */
  retryWrite: () => void;
  /** Writes every waiting edit now: the lock click, a view switch (the hook does the page's own events). */
  flush: () => void;
  retry: () => void;
  /** What the calendar comparison reads (061): the data with the join and leave edits, and the days off not yet answered. */
  held: HeldDaysOff;
  /** Adds the ranges to the person's team sprints that lack them, as one write (061/FR-008). */
  addDaysOffRanges: (personId: string, ranges: DayRange[]) => void;
  /** The last add wrote no sprint: its days off changed in Azure DevOps meanwhile. */
  addConflict: boolean;
  /** The host's `sharedData` and `sharedWritten`: true when taken. */
  onHost: (m: PlannerHostMessage) => boolean;
}

export interface HeldDaysOff {
  data: SharedData | undefined;
  /** A person's whole list as edited. */
  daysOff: Readonly<Record<string, readonly DayRange[]>>;
  /** The ranges being added, by person. */
  adding: Readonly<Record<string, readonly DayRange[]>>;
}

type AddItem = Extract<QueueItem, { kind: "copyOff" }>;
const NO_ADDS: ReadonlyMap<string, AddItem> = new Map();
const isAdd = (item: QueueItem): item is AddItem => item.kind === "copyOff" && item.adds === true;
const withoutKeys = (
  map: ReadonlyMap<string, AddItem>,
  keys: readonly string[],
): ReadonlyMap<string, AddItem> =>
  keys.some((k) => map.has(k)) ? new Map([...map].filter(([k]) => !keys.includes(k))) : map;

/** The people's values in a sprint that the screen held when the edits were made (what the host compares). */
function baseOf(data: SharedData | undefined, items: readonly QueueItem[]): SharedBase {
  const base: SharedBase = {};
  const add = (personId: string, c: SharedData["capacities"][number]): void => {
    const entry = c.people[personId];
    if (entry) base[personId] = { ...base[personId], [sprintKey(c)]: entry };
  };
  for (const item of items) {
    if (item.kind === "hours") {
      const c = data?.capacities.find(
        (x) => x.teamId === item.teamId && x.sprintId === item.sprintId,
      );
      if (c) add(item.personId, c);
    } else if (item.kind === "daysOff" || item.kind === "copyOff") {
      for (const c of data?.capacities ?? []) add(item.personId, c);
    }
  }
  return base;
}

/** The messages' edits of a batch. */
function editsOf(items: readonly QueueItem[]): SharedEdits {
  const edits: SharedEdits = { hours: {}, daysOff: {}, join: [], leave: [] };
  for (const item of items) {
    if (item.kind === "hours")
      edits.hours[item.personId] = {
        ...edits.hours[item.personId],
        [`${item.teamId}/${item.sprintId}`]: { ...item.hours },
      };
    else if (item.kind === "daysOff")
      edits.daysOff[item.personId] = item.ranges.map((r) => ({ ...r }));
    else if (item.kind === "copyOff")
      (edits.copyDaysOff ??= {})[item.personId] = [
        ...(edits.copyDaysOff[item.personId] ?? []),
        ...item.ranges.map((r) => ({ ...r })),
      ];
    else if (item.kind === "join") edits.join.push(item.edit);
    else edits.leave.push(item.edit);
  }
  return edits;
}

/**
 * The Members capacity view's state (045, 051): asks the host for `sharedData` while the view is shown, shows each
 * edit at once and writes it through the write queue (`writeShared`, FR-009–FR-012): hours and days off after a
 * pause, join and leave at once. The host's `sharedWritten` updates what the screen holds (the base of the next
 * edit), marks conflicts and failures.
 */
export function useSharedCapacity(input: {
  active: boolean;
  send: Send;
  plan: PlanSnapshot | undefined;
  capacity: CapacityData | undefined;
  today: Day;
  /** A host error shown by the page, while no data has come. */
  error: string | undefined;
  /** The planner lock is closed: nothing is written (a waiting edit is "not saved"). */
  locked?: boolean;
}): SharedCapacityState {
  const { active, send, plan, capacity, today, error, locked = false } = input;
  const [data, setData] = useState<SharedData | undefined>();
  const [daysOff, setDaysOff] = useState<Record<string, DayRange[]>>({});
  const heldOff = useRef(daysOff);
  // The hours typed on the bars, marks and busy keys live in the page's UI store (056/D2); `getState()` is current at
  // once, as several pointer or wheel events may come before the page draws again.
  // The board reads the hours handed to the write only (`held`); a step on a bar goes to `pending`, read by that bar.
  const hours = useCapacityUi((s) => s.held);
  const [membership, setMembership] = useState<MembershipEdits>(NO_MEMBERSHIP_EDITS);
  const marks = useCapacityUi((s) => s.marks);
  const busyKeys = useCapacityUi((s) => s.busyKeys);
  const [writeError, setWriteError] = useState<string | undefined>();
  /** The calendar's adds sent and not yet answered, by key. */
  const [adds, setAdds] = useState(NO_ADDS);
  const [addConflict, setAddConflict] = useState(false);
  const latest = useRef({ data, locked, send });
  latest.current = { data, locked, send };
  /** The edits that were not saved, by key, for Retry. */
  const unsavedItems = useRef(new Map<string, QueueItem>());
  /** The key of each join and leave edit (they have no key of their own). */
  const editKeys = useRef(new Map<object, string>());
  const editCount = useRef(0);

  const markUnsaved = useCallback(
    (pairs: readonly (readonly [string, QueueItem])[], message: string) => {
      for (const [key, item] of pairs) unsavedItems.current.set(key, item);
      setAdds((cur) =>
        withoutKeys(
          cur,
          pairs.map(([k]) => k),
        ),
      );
      capacityUi
        .getState()
        .addMarks(
          Object.fromEntries(pairs.map(([k]) => [k, { state: "notSaved" as const, message }])),
        );
      setWriteError(message);
    },
    [],
  );

  const queue = useRef<WriteQueue | undefined>(undefined);
  if (!queue.current) {
    queue.current = new WriteQueue((batch: Batch) => {
      const { data: held, locked: closed, send: out } = latest.current;
      if (closed) {
        // The host refuses a write while locked and does not answer: say it here.
        queue.current?.settle(batch.seq);
        markUnsaved(
          batch.keys.map((k, i) => [k, batch.items[i] as QueueItem] as const),
          "Not saved: the plan is locked (Edit plan, then Retry)",
        );
        syncBusy();
        return;
      }
      out({
        type: "writeShared",
        seq: batch.seq,
        edits: editsOf(batch.items),
        base: baseOf(held, batch.items),
      });
      syncBusy();
    });
  }
  const q = queue.current;
  // Writing shows only while a write is in flight: an edit held on its bar or waiting for its pause is not yet written.
  function syncBusy(): void {
    capacityUi.getState().setBusy(q.sending());
  }

  // The page may start on this view (a hidden panel is not retained: its page starts again when shown and restores the
  // view). The host has no plan yet then and drops the request without an answer, so it is asked again once the plan has
  // come.
  const planReady = plan !== undefined;
  useEffect(() => {
    if (active) send({ type: "sharedNeeded" });
  }, [active, send, planReady]);

  // A pause is not waited out when the view goes, the page hides or the planner closes (FR-010).
  useEffect(() => {
    if (!active) return;
    const flush = (): void => {
      q.flush();
      syncBusy();
    };
    const hidden = (): void => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
      flush();
    };
  }, [active, q]);
  useEffect(() => () => q.dispose(), [q]);

  // The lock closed with edits waiting: they are not written (Edge Cases); Retry after Edit plan.
  useEffect(() => {
    if (!locked) return;
    const waiting = q.takePending();
    if (waiting.length === 0) return;
    markUnsaved(waiting, "Not saved: the plan was locked (Edit plan, then Retry)");
    syncBusy();
  }, [locked, q, markUnsaved]);

  const release = releaseOf(plan);
  const releaseEnd = release?.end;
  const releaseName = release?.name;
  // Assignees come with the plan, so the list follows every change of it with no request (060/FR-009).
  const assigned = useMemo(() => openWork(plan?.items ?? []), [plan?.items]);
  // The planner's names first; then the host's (team members, capacity reads) and the plan's assignees.
  const names = useMemo(
    () => ({
      ...assigned.names,
      ...data?.names,
      ...Object.fromEntries((capacity?.people ?? []).map((p) => [p.key, p.name])),
    }),
    [assigned.names, capacity?.people, data?.names],
  );
  const shown = useMemo(
    () => (data ? withMembership(data, membership) : undefined),
    [data, membership],
  );
  const adding = useMemo(() => {
    const out: Record<string, DayRange[]> = {};
    for (const item of adds.values()) (out[item.personId] ??= []).push(...item.ranges);
    return out;
  }, [adds]);
  const held = useMemo<HeldDaysOff>(
    () => ({ data: shown, daysOff, adding }),
    [shown, daysOff, adding],
  );
  const lastModel = useRef<SharedModel | undefined>(undefined);
  const model = useMemo(() => {
    // Built when Members capacity is shown, in the render that shows it: the data of the view that is not shown waits.
    if (!(active && shown && releaseEnd !== undefined)) return undefined;
    const built = buildSharedModel({
      data: shown,
      today,
      releaseEnd,
      ...(releaseName ? { releaseName } : {}),
      names,
      activities: capacity?.activities ?? [],
      daysOff,
      adding,
      hoursEdits: hours,
      work: assigned.work,
    });
    // A person whose row did not change keeps their object (056/D5): a bar left redraws that person only.
    lastModel.current = keepShared(lastModel.current, built);
    return lastModel.current;
  }, [
    active,
    shown,
    today,
    releaseEnd,
    releaseName,
    names,
    capacity?.activities,
    daysOff,
    adding,
    hours,
    assigned.work,
  ]);

  const sprints = data?.sprints;
  const putHours = useCallback((next: SharedEdits["hours"]): void => {
    capacityUi.getState().setHeld(next);
  }, []);
  const putOff = useCallback((next: Record<string, DayRange[]>): void => {
    heldOff.current = next;
    setDaysOff(next);
  }, []);
  const clearMark = useCallback((key: string): void => {
    unsavedItems.current.delete(key);
    capacityUi.getState().clearMark(key);
  }, []);
  /** The person's activities in a sprint: typed, else as read. */
  const hoursOf = (bar: BarAddress): Hours | undefined => {
    const key = sprintKey(bar);
    const ui = capacityUi.getState();
    const typed = ui.pending[bar.personId]?.[key] ?? ui.held[bar.personId]?.[key];
    if (typed) return typed;
    const cap = data?.capacities.find((c) => sprintKey(c) === key);
    const entry = cap?.people[bar.personId];
    return entry ? { ...entry.activities } : undefined;
  };
  /** The person's activities in a sprint as read from Azure DevOps. */
  const readOf = (bar: BarAddress): Hours | undefined =>
    data?.capacities.find((c) => sprintKey(c) === sprintKey(bar))?.people[bar.personId]?.activities;
  /** Lets go of the hours of the sprint in `layer` (the gesture's or the write's). */
  const dropFrom = (layer: "pending" | "held", bar: BarAddress): void => {
    const cur = capacityUi.getState()[layer];
    const key = sprintKey(bar);
    if (cur[bar.personId]?.[key] === undefined) return;
    const { [key]: _dropped, ...rest } = cur[bar.personId] ?? {};
    const { [bar.personId]: _person, ...others } = cur;
    const next = Object.keys(rest).length > 0 ? { ...others, [bar.personId]: rest } : others;
    if (layer === "pending") capacityUi.getState().setPending(next);
    else putHours(next);
  };
  /** Lets go of the hours held for the sprint, typed or handed to the write. */
  const dropBar = (bar: BarAddress): void => {
    dropFrom("pending", bar);
    dropFrom("held", bar);
  };
  /** The bar's gesture ends: its hours go to the write, and the board draws them (the person's pieces only). */
  const handOver = (bar: BarAddress): void => {
    const ui = capacityUi.getState();
    const key = sprintKey(bar);
    const typed = ui.pending[bar.personId]?.[key];
    if (typed === undefined) return;
    dropFrom("pending", bar);
    const held = capacityUi.getState().held;
    putHours({ ...held, [bar.personId]: { ...held[bar.personId], [key]: typed } });
  };
  /**
   * Holds the sprint's list and queues its write; a list back to what was read is not an edit (nothing to write),
   * unless a write of that bar is in flight: then the value read is written back after its result.
   */
  const setBar = (bar: BarAddress, next: Hours): void => {
    const cur = capacityUi.getState().pending;
    const key = sprintKey(bar);
    const wk = writeKey(bar.personId, bar.teamId, bar.sprintId);
    clearMark(wk);
    if (sameHours(next, readOf(bar)) && !q.inFlight(wk)) {
      dropBar(bar);
      q.cancel(wk);
      syncBusy();
      return;
    }
    capacityUi.getState().setPending({
      ...cur,
      [bar.personId]: { ...cur[bar.personId], [key]: next },
    });
    q.hold(wk, {
      kind: "hours",
      personId: bar.personId,
      teamId: bar.teamId,
      sprintId: bar.sprintId,
      hours: next,
    });
    syncBusy();
  };
  /** The person's team sprints with the hours the screen holds (typed, else read), for a repeat (FR-009). */
  const repeatSprints = (personId: string): RepeatSprint[] =>
    (shown?.capacities ?? [])
      .filter((c) => takesPartIn(c.people, personId))
      .map((c) => {
        const info = sprints?.find((s) => s.teamId === c.teamId && s.sprintId === c.sprintId);
        const ui = capacityUi.getState();
        const typed = ui.pending[personId]?.[sprintKey(c)] ?? ui.held[personId]?.[sprintKey(c)];
        return {
          teamId: c.teamId,
          sprintId: c.sprintId,
          start: c.start,
          end: c.end,
          hours: typed ?? { ...c.people[personId]?.activities },
          ...(info?.leftOut ? { readOnly: true } : {}),
        };
      });
  const addressOf = (personId: string, s: { teamId: string; sprintId: string }): BarAddress => ({
    personId,
    teamId: s.teamId,
    sprintId: s.sprintId,
  });
  const preview = (bar: BarAddress, activities: string[], day: Day): RepeatPreview => {
    const { targets, skipped } = repeatTargets({
      sprints: repeatSprints(bar.personId),
      origin: bar,
      day,
      today,
      activities,
    });
    return {
      targets: targets.map((s) => addressOf(bar.personId, s)),
      skipped: skipped.map((k) => ({ bar: addressOf(bar.personId, k.sprint), reason: k.reason })),
    };
  };
  /** The sprint edited and, with a day, the sprints a repeat on that day reaches. */
  const reach = (bar: BarAddress, activities: string[], day: Day | undefined): BarAddress[] => [
    bar,
    ...(day === undefined ? [] : preview(bar, activities, day).targets),
  ];
  const step = (data?.units ?? unitsOf(undefined)).time.step;
  const bars: BarEdits = {
    step: (bar, activity, notches, day) => {
      for (const b of reach(bar, [activity], day)) {
        const cur = hoursOf(b);
        const next = cur && stepActivity(cur, activity, notches, step);
        if (next) setBar(b, next);
      }
    },
    remove: (bar, activity) => {
      const cur = hoursOf(bar);
      const next = cur && removeActivity(cur, activity);
      if (next) setBar(bar, next);
    },
    drag: (bar, left, right, steps, day) => {
      const all = reach(bar, [left, right], day);
      const held = all.map((b) => hoursOf(b));
      if (held.some((h) => !h)) return 0;
      // The step is cut where any of the sprints would leave an activity under one step.
      const taken = dragSteps(held as Hours[], left, right, steps, step);
      if (taken !== 0)
        all.forEach((b, i) =>
          setBar(b, dragActivities(held[i] as Hours, left, right, taken, step)),
        );
      return taken;
    },
    // The exact-hours card's Done: written at once (FR-010).
    set: (bar, next) => {
      setBar(bar, next);
      handOver(bar);
      q.flush(writeKey(bar.personId, bar.teamId, bar.sprintId));
      syncBusy();
    },
    // The pointer or the focus left the bar: its edit and a repeat's (the person's other sprints) go now.
    flush: (bar) => {
      const prefix = `${bar.personId}|`;
      const keys = q.waiting().filter((k) => k.startsWith(prefix) && !k.endsWith("|daysOff"));
      // The gesture ends: the hours leave `pending` for the write, and the person's meters and totals draw them.
      for (const [sk] of Object.entries(capacityUi.getState().pending[bar.personId] ?? {})) {
        const [teamId = "", sprintId = ""] = sk.split("/");
        if (keys.includes(writeKey(bar.personId, teamId, sprintId)))
          handOver({ personId: bar.personId, teamId, sprintId });
      }
      q.flush(keys);
      syncBusy();
    },
    preview,
  };
  /** The result of a write: what the screen holds is now what Azure DevOps holds (the base of the next edit). */
  const written = useCallback(
    (m: Extract<PlannerHostMessage, { type: "sharedWritten" }>, batch: Batch): void => {
      const failedBy = new Map(m.failed.map((f) => [f.key, f.message]));
      const nowBy = new Map(m.conflicts.map((c) => [c.key, c.now]));
      setData((cur) => {
        if (!cur) return cur;
        const capacities = cur.capacities.map((c) => {
          const fresh = m.capacities.find((x) => sprintKey(x) === sprintKey(c));
          return fresh ?? c;
        });
        for (const [key, now] of nowBy) {
          const k = parseWriteKey(key);
          const i = capacities.findIndex(
            (c) => c.teamId === k?.teamId && c.sprintId === k?.sprintId,
          );
          const c = capacities[i];
          if (k && c)
            capacities[i] = { ...c, people: { ...c.people, [k.personId]: now as CapacityPerson } };
        }
        return { ...cur, capacities };
      });
      const next: Record<string, BarWrite> = {};
      const drop: string[] = [];
      const anyFailed = m.failed.length > 0;
      setAdds((cur) => withoutKeys(cur, batch.keys));
      for (const [i, item] of batch.items.entries()) {
        const key = batch.keys[i] as string;
        if (item.kind === "hours") {
          if (failedBy.has(key)) {
            next[key] = { state: "notSaved", message: failedBy.get(key) as string };
            unsavedItems.current.set(key, item);
            continue;
          }
          const sk = `${item.teamId}/${item.sprintId}`;
          const ui = capacityUi.getState();
          const at = { personId: item.personId, teamId: item.teamId, sprintId: item.sprintId };
          // What Azure DevOps holds now is what was sent: let go of it; a newer step on the bar stays shown.
          const heldNow = ui.held[item.personId]?.[sk];
          if (heldNow && sameHours(heldNow, item.hours)) dropFrom("held", at);
          const typedNow = ui.pending[item.personId]?.[sk];
          if (typedNow && sameHours(typedNow, item.hours)) dropFrom("pending", at);
          if (nowBy.has(key))
            next[key] = { state: "conflict", message: "Changed in Azure DevOps meanwhile" };
          else drop.push(key);
        } else if (item.kind === "daysOff") {
          const mine = (k: string): boolean => parseWriteKey(k)?.personId === item.personId;
          const failed = m.failed.find((f) => mine(f.key));
          if (failed) {
            next[key] = { state: "notSaved", message: failed.message };
            unsavedItems.current.set(key, item);
            continue;
          }
          if (JSON.stringify(heldOff.current[item.personId]) === JSON.stringify(item.ranges)) {
            const { [item.personId]: _off, ...rest } = heldOff.current;
            putOff(rest);
          }
          for (const c of m.conflicts)
            if (mine(c.key))
              next[c.key] = { state: "conflict", message: "Changed in Azure DevOps meanwhile" };
          drop.push(key);
        } else if (item.kind === "copyOff") {
          const failed = m.failed.find((f) => parseWriteKey(f.key)?.personId === item.personId);
          if (failed) {
            next[key] = { state: "notSaved", message: failed.message };
            unsavedItems.current.set(key, item);
            continue;
          }
          // An add that wrote no sprint says so; a partial one does not (061/FR-008).
          const own = (k: string): boolean => parseWriteKey(k)?.personId === item.personId;
          if (item.adds && m.conflicts.some((c) => own(c.key)) && !m.written.some(own))
            setAddConflict(true);
          drop.push(key);
        } else {
          // Join and leave: out of the held edits once Azure DevOps holds them; kept, with Retry, when not written.
          if (anyFailed) {
            next[key] = { state: "notSaved", message: m.failed[0]?.message ?? "Not saved" };
            unsavedItems.current.set(key, item);
            continue;
          }
          const edit = item.edit;
          setMembership((cur) =>
            item.kind === "join"
              ? { ...cur, join: cur.join.filter((e) => e !== edit) }
              : { ...cur, leave: cur.leave.filter((e) => e !== edit) },
          );
          drop.push(key);
        }
      }
      for (const k of drop) unsavedItems.current.delete(k);
      capacityUi.getState().settleMarks(drop, next);
      const message = m.failed[0]?.message;
      setWriteError(message);
      syncBusy();
    },
    [q, putOff],
  );
  const onHost = useCallback(
    (m: PlannerHostMessage): boolean => {
      switch (m.type) {
        case "sharedData": {
          const { type: _type, ...rest } = m;
          setData(rest);
          // A Refresh drops the edits that were not saved (FR-012); the ones waiting or in flight stay.
          const live = q.keys();
          const keep = (key: string): boolean => live.has(key);
          const kept = (layer: SharedEdits["hours"]): SharedEdits["hours"] =>
            Object.fromEntries(
              Object.entries(layer).flatMap(([p, bySprint]) => {
                const left = Object.entries(bySprint).filter(([sk]) =>
                  keep(`${p}|${sk.replace("/", "|")}`),
                );
                return left.length > 0 ? [[p, Object.fromEntries(left)] as const] : [];
              }),
            );
          // The gesture in progress stays shown (its key is waiting in the queue).
          putHours(kept(capacityUi.getState().held));
          capacityUi.getState().setPending(kept(capacityUi.getState().pending));
          putOff(
            Object.fromEntries(
              Object.entries(heldOff.current).filter(([p]) => keep(daysOffKey(p))),
            ),
          );
          const dead = new Set(unsavedItems.current.keys());
          setMembership((cur) => ({
            join: cur.join.filter((e) => !dead.has(editKeys.current.get(e) ?? "")),
            leave: cur.leave.filter((e) => !dead.has(editKeys.current.get(e) ?? "")),
          }));
          unsavedItems.current.clear();
          capacityUi.getState().clearMarks();
          setWriteError(undefined);
          return true;
        }
        case "sharedWritten": {
          const batch = q.settle(m.seq);
          if (batch) written(m, batch);
          return true;
        }
        case "error": {
          // An error while writes run ends them: they are not saved, with the host's reason.
          const flying = q.settleAll();
          if (flying.length === 0) return false;
          for (const b of flying)
            markUnsaved(
              b.keys.map((k, i) => [k, b.items[i] as QueueItem] as const),
              m.message,
            );
          syncBusy();
          return true;
        }
        default:
          return false;
      }
    },
    [q, putHours, putOff, written, markUnsaved],
  );
  // A person's list starts from the days off read (merged across their teams), then each change is held whole.
  const listOf = useCallback(
    (personId: string): DayRange[] =>
      daysOff[personId] ??
      model?.people
        .find((p) => p.id === personId)
        ?.daysOff.map((r) => ({ start: r.start, end: r.end })) ??
      [],
    [daysOff, model],
  );
  /** Holds the person's whole list and queues its write. */
  const setOff = (personId: string, list: DayRange[]): void => {
    putOff({ ...heldOff.current, [personId]: list });
    clearMark(daysOffKey(personId));
    q.put(daysOffKey(personId), { kind: "daysOff", personId, ranges: list });
    syncBusy();
  };
  const changeOff: SharedCapacityState["changeDaysOff"] = (personId, index, range) =>
    setOff(personId, changeDaysOff(listOf(personId), index, range));
  const removeOff: SharedCapacityState["removeDaysOff"] = (personId, index) =>
    setOff(personId, removeDaysOff(listOf(personId), index));
  const toggleOff: SharedCapacityState["toggleDaysOff"] = (personId, days) =>
    setOff(personId, toggleDaysOff(listOf(personId), days));
  /** Copy to the other teams (045/FR-011): its own key, written at once (a pending list edit stays queued). */
  const copyOff: SharedCapacityState["copyDaysOff"] = (personId, range) => {
    q.put(
      `${personId}|copyOff|${String(++editCount.current)}`,
      {
        kind: "copyOff",
        personId,
        ranges: [range],
      },
      true,
    );
    syncBusy();
  };
  const addRanges: SharedCapacityState["addDaysOffRanges"] = (personId, ranges) => {
    setAddConflict(false);
    // An earlier add of the same days that was not saved gives way to this one.
    const same = JSON.stringify(ranges);
    for (const [key, item] of unsavedItems.current)
      if (isAdd(item) && item.personId === personId && JSON.stringify(item.ranges) === same)
        clearMark(key);
    const key = `${personId}|copyOff|${String(++editCount.current)}`;
    const item: AddItem = { kind: "copyOff", personId, ranges, adds: true };
    setAdds((cur) => new Map(cur).set(key, item));
    q.put(key, item, true);
    syncBusy();
  };
  const checkOff: SharedCapacityState["checkDaysOff"] = (personId, range) =>
    data ? checkDaysOff(data, personId, range) : { beyond: [] };

  /** Join and leave are written at once; they stay in `membership` until the host answers. */
  const sendEdit = (item: QueueItem & { kind: "join" | "leave" }): void => {
    const key = `${item.kind}|${++editCount.current}`;
    editKeys.current.set(item.edit, key);
    q.put(key, item, true);
    syncBusy();
  };

  const retryWrite = (): void => {
    if (latest.current.locked) return;
    const items = [...unsavedItems.current.entries()];
    unsavedItems.current.clear();
    capacityUi.getState().clearMarks();
    setWriteError(undefined);
    for (const [key, item] of items) {
      // The edit as the screen holds it now, when it was changed since.
      const now: QueueItem =
        item.kind === "hours"
          ? {
              ...item,
              hours:
                capacityUi.getState().pending[item.personId]?.[`${item.teamId}/${item.sprintId}`] ??
                capacityUi.getState().held[item.personId]?.[`${item.teamId}/${item.sprintId}`] ??
                item.hours,
            }
          : item.kind === "daysOff"
            ? { ...item, ranges: heldOff.current[item.personId] ?? item.ranges }
            : item;
      if (isAdd(now)) setAdds((cur) => new Map(cur).set(key, now));
      q.put(key, now, true);
    }
    syncBusy();
  };

  const state: SharedCapacityState["state"] = !model
    ? error !== undefined && !data
      ? "error"
      : "reading"
    : model.people.length === 0
      ? "empty"
      : "ready";

  const writeStates: Record<string, BarWrite> = { ...marks };
  for (const k of busyKeys)
    if (!(k in writeStates) && !k.startsWith("join|") && !k.startsWith("leave|"))
      writeStates[k] = { state: "writing" };
  // The row the calendar's days go to shows them as being written.
  for (const [key, item] of adds)
    if (busyKeys.has(key)) writeStates[daysOffKey(item.personId)] ??= { state: "writing" };

  return {
    state,
    model,
    photos: data?.photos,
    bars,
    membership,
    join: (edit, hours) => {
      setMembership((cur) => withJoin(cur, edit));
      if (!hours) {
        sendEdit({ kind: "join", edit });
        return;
      }
      // The join and the hours go in one message: the host writes the hours on the entry the join adds.
      const key = `join|${++editCount.current}`;
      editKeys.current.set(edit, key);
      q.hold(key, { kind: "join", edit });
      const bar = { personId: edit.personId, teamId: edit.teamId, sprintId: edit.fromSprintId };
      setBar(bar, hours);
      q.flush([key, writeKey(bar.personId, bar.teamId, bar.sprintId)]);
      syncBusy();
    },
    leave: (edit) => {
      // Out of one sprint only: the hours typed there go too.
      if (edit.onlyThis) {
        const bar = { personId: edit.personId, teamId: edit.teamId, sprintId: edit.fromSprintId };
        dropBar(bar);
        q.cancel(writeKey(bar.personId, bar.teamId, bar.sprintId));
      }
      setMembership((cur) => withLeave(cur, edit));
      sendEdit({ kind: "leave", edit });
    },
    changeDaysOff: changeOff,
    copyDaysOff: copyOff,
    removeDaysOff: removeOff,
    toggleDaysOff: toggleOff,
    checkDaysOff: checkOff,
    writeStates,
    writing: busyKeys.size > 0,
    unsaved: Object.values(marks).filter((w) => w.state === "notSaved").length,
    writeError,
    retryWrite,
    flush: () => {
      q.flush();
      syncBusy();
    },
    retry: () => send({ type: "sharedNeeded" }),
    held,
    addDaysOffRanges: addRanges,
    addConflict,
    onHost,
  };
}
