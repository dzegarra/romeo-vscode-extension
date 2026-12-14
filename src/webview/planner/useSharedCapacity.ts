import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Day } from "../../core/planner/dates.ts";
import {
  NO_MEMBERSHIP_EDITS,
  takesPartIn,
  withJoin,
  withLeave,
  withoutJoin,
  type JoinEdit,
  type LeaveEdit,
  type MembershipEdits,
} from "../../core/planner/people/participation.ts";
import {
  dragActivities,
  dragSteps,
  type CapacityDiff,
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
import type {
  BarAddress,
  BarEdits,
  RepeatPreview,
} from "../components/SharedCapacity/SharedCapacity.tsx";
import type { SharedModel } from "../components/SharedCapacity/model.ts";
import type {
  CapacityData,
  PlannerHostMessage,
  PlannerMessage,
  PlanSnapshot,
  SharedData,
} from "../plannerProtocol.ts";
import type {
  CapacityApplyLabels,
  CapacityApplyState,
  ConflictChoice,
  TargetNote,
} from "../components/CapacityApplyDialog/CapacityApplyDialog.tsx";
import {
  applyEditsOf,
  applyLabelsOf,
  addDaysOff,
  changeCountOf,
  buildSharedModel,
  changeDaysOff,
  checkDaysOff,
  heldAfterApply,
  targetNotesOf,
  withMembership,
  withoutConflict,
  removeDaysOff,
  sortedPreview,
} from "./sharedBoard.ts";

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

export interface SharedCapacityState {
  /** `reading` until the host's `sharedData` arrives; `error` when the read failed. */
  state: "reading" | "ready" | "empty" | "error";
  model: SharedModel | undefined;
  /** The lead's edits are held (Discard edits is shown). */
  edited: boolean;
  /** How many capacities Save would change (the Save dialog recounts against fresh reads). */
  changes: number;
  /** Add a range to a person's days off (their whole list is then held until Apply). */
  addDaysOff: (personId: string, range: DayRange) => void;
  /** Replaces the range at `index` of the person's list (an end dragged, new dates typed). */
  changeDaysOff: (personId: string, index: number, range: DayRange) => void;
  removeDaysOff: (personId: string, index: number) => void;
  /** What the adding row says about typed dates: end before start, parts beyond a team's last sprint. */
  checkDaysOff: (personId: string, range: DayRange) => { error?: string; beyond: string[] };
  /** The hours typed on the bars (FR-006, FR-007) are held until Apply. */
  bars: BarEdits;
  /** The join and leave edits held until Apply (FR-018). */
  membership: MembershipEdits;
  /** Adds a person to a team's sprint only, or from that sprint on (a 0 h entry, then the split gives their share). */
  join: (edit: JoinEdit) => void;
  /** Takes back a join. */
  undoJoin: (edit: JoinEdit) => void;
  /** The person's entries go off the pages from that sprint on, or in that sprint only (Remove user). */
  leave: (edit: LeaveEdit) => void;
  discard: () => void;
  /** Apply…: asks the host for the preview (`applyShared`); the Apply dialog answers it. */
  apply: () => void;
  /** The Apply dialog: undefined while it is closed. */
  dialog:
    | { state: CapacityApplyState; labels: CapacityApplyLabels; targetNotes: TargetNote[] }
    | undefined;
  /** A conflict of the result: Take drops the edit for that person and sprint, Keep holds it for the next Apply. */
  resolveConflict: (diff: CapacityDiff, choice: ConflictChoice) => void;
  confirm: () => void;
  cancel: () => void;
  retry: () => void;
  /** The host's `sharedData`: true when taken. */
  onHost: (m: PlannerHostMessage) => boolean;
}

/**
 * The Members capacity view's state (045): asks the host for `sharedData` while the view is shown, keeps the
 * period edits in the page (nothing is written), builds the model and sends `applyShared` on Apply…
 */
export function useSharedCapacity(input: {
  active: boolean;
  send: Send;
  plan: PlanSnapshot | undefined;
  capacity: CapacityData | undefined;
  today: Day;
  /** A host error shown by the page, while no data has come. */
  error: string | undefined;
}): SharedCapacityState {
  const { active, send, plan, capacity, today, error } = input;
  const [data, setData] = useState<SharedData | undefined>();
  const [daysOff, setDaysOff] = useState<Record<string, DayRange[]>>({});
  const [hours, setHours] = useState<SharedEdits["hours"]>({});
  // The same edits, current at once: several pointer or wheel events may come before the page draws again.
  const heldHours = useRef(hours);
  const [membership, setMembership] = useState<MembershipEdits>(NO_MEMBERSHIP_EDITS);
  const [applying, setApplying] = useState<CapacityApplyState | undefined>();

  useEffect(() => {
    if (active) send({ type: "sharedNeeded" });
  }, [active, send]);

  const release = releaseOf(plan);
  const releaseEnd = release?.end;
  const releaseName = release?.name;
  // The planner's names first; the host's (team members, capacity reads) for the people it has none for.
  const names = useMemo(
    () => ({
      ...data?.names,
      ...Object.fromEntries((capacity?.people ?? []).map((p) => [p.key, p.name])),
    }),
    [capacity?.people, data?.names],
  );
  const photos = useMemo(
    () =>
      Object.fromEntries(
        (capacity?.people ?? []).flatMap((p) => (p.photo ? [[p.key, p.photo] as const] : [])),
      ),
    [capacity?.people],
  );
  const shown = useMemo(
    () => (data ? withMembership(data, membership) : undefined),
    [data, membership],
  );
  const model = useMemo(
    () =>
      shown && releaseEnd !== undefined
        ? buildSharedModel({
            data: shown,
            today,
            releaseEnd,
            ...(releaseName ? { releaseName } : {}),
            names,
            activities: capacity?.activities ?? [],
            daysOff,
            hoursEdits: hours,
          })
        : undefined,
    [shown, today, releaseEnd, releaseName, names, capacity?.activities, daysOff, hours],
  );

  const sprints = data?.sprints;
  const putHours = useCallback((next: SharedEdits["hours"]): void => {
    heldHours.current = next;
    setHours(next);
  }, []);
  /** The person's activities in a sprint: typed, else as read. */
  const hoursOf = (bar: BarAddress): Hours | undefined => {
    const key = sprintKey(bar);
    const typed = heldHours.current[bar.personId]?.[key];
    if (typed) return typed;
    const cap = data?.capacities.find((c) => sprintKey(c) === key);
    const entry = cap?.people[bar.personId];
    return entry ? { ...entry.activities } : undefined;
  };
  /** The person's activities in a sprint as read from Azure DevOps. */
  const readOf = (bar: BarAddress): Hours | undefined =>
    data?.capacities.find((c) => sprintKey(c) === sprintKey(bar))?.people[bar.personId]?.activities;
  /** Lets go of the hours held for the sprint. */
  const dropBar = (bar: BarAddress): void => {
    const cur = heldHours.current;
    const key = sprintKey(bar);
    if (cur[bar.personId]?.[key] === undefined) return;
    const { [key]: _dropped, ...rest } = cur[bar.personId] ?? {};
    const { [bar.personId]: _person, ...others } = cur;
    putHours(Object.keys(rest).length > 0 ? { ...others, [bar.personId]: rest } : others);
  };
  /** Holds the sprint's list; a list back to what was read is not an edit (no pending bar, nothing to save). */
  const setBar = (bar: BarAddress, next: Hours): void => {
    const cur = heldHours.current;
    const key = sprintKey(bar);
    if (sameHours(next, readOf(bar))) {
      dropBar(bar);
      return;
    }
    putHours({
      ...cur,
      [bar.personId]: { ...cur[bar.personId], [key]: next },
    });
  };
  /** The person's team sprints with the hours the screen holds (typed, else read), for a repeat (FR-009). */
  const repeatSprints = (personId: string): RepeatSprint[] =>
    (shown?.capacities ?? [])
      .filter((c) => takesPartIn(c.people, personId))
      .map((c) => {
        const info = sprints?.find((s) => s.teamId === c.teamId && s.sprintId === c.sprintId);
        const typed = heldHours.current[personId]?.[sprintKey(c)];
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
    set: (bar, next) => setBar(bar, next),
    preview,
  };
  const onHost = useCallback(
    (m: PlannerHostMessage): boolean => {
      switch (m.type) {
        case "sharedData": {
          const { type: _type, ...rest } = m;
          setData(rest);
          return true;
        }
        case "applyPreview": {
          const { type: _type, ...rest } = m;
          // `diffs` holds the left-out ones too (listed under `leftOut`): the edits, count and progress are the rest.
          const sorted = sortedPreview(rest, sprints ?? []);
          setApplying({
            kind: "preview",
            ...sorted,
            diffs: sorted.diffs.filter((d) => !d.leftOut),
          });
          return true;
        }
        case "applyProgress": {
          const key = JSON.stringify([m.teamId, m.sprintId, m.personId]);
          setApplying((cur) => {
            if (cur?.kind !== "writing") return cur;
            const line = cur.lines.find((l) => l.key === key && !l.done);
            if (!line) return cur;
            return {
              ...cur,
              done: cur.done + 1,
              lines: cur.lines.map((l) => (l === line ? { ...l, done: true } : l)),
            };
          });
          return true;
        }
        case "applyResult": {
          const { type: _type, ...rest } = m;
          // A clean Apply shows "All set" (the dialog closes by itself); the result screen shows what was not written.
          const clean =
            rest.conflicts.length === 0 && rest.failed.length === 0 && rest.forbidden.length === 0;
          setApplying(
            !clean
              ? { kind: "result", ...rest }
              : rest.written.length > 0
                ? { kind: "saved", count: rest.written.length }
                : undefined,
          );
          // The held edits were written: the page reads the capacities again (the host forgot its held ones).
          // A conflict keeps its edit until the lead chooses Take or Keep.
          const kept = heldAfterApply({ hours: heldHours.current, daysOff }, rest.conflicts);
          setDaysOff(kept.daysOff);
          setMembership(NO_MEMBERSHIP_EDITS);
          putHours(kept.hours);
          send({ type: "sharedNeeded" });
          return true;
        }
        case "error":
          // An error while Apply reads or writes ends in the dialog; any other goes on to the page.
          if (applying?.kind !== "reading" && applying?.kind !== "writing") return false;
          setApplying({ kind: "error", message: m.message });
          return true;
        default:
          return false;
      }
    },
    [applying?.kind, send, sprints, putHours, daysOff],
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
  const addOff: SharedCapacityState["addDaysOff"] = (personId, range) =>
    setDaysOff((cur) => ({ ...cur, [personId]: addDaysOff(listOf(personId), range) }));
  const changeOff: SharedCapacityState["changeDaysOff"] = (personId, index, range) =>
    setDaysOff((cur) => ({ ...cur, [personId]: changeDaysOff(listOf(personId), index, range) }));
  const removeOff: SharedCapacityState["removeDaysOff"] = (personId, index) =>
    setDaysOff((cur) => ({ ...cur, [personId]: removeDaysOff(listOf(personId), index) }));
  const checkOff: SharedCapacityState["checkDaysOff"] = (personId, range) =>
    data ? checkDaysOff(data, personId, range) : { beyond: [] };

  const changes = useMemo(
    () =>
      data
        ? changeCountOf(
            data,
            { hours, daysOff, join: [...membership.join], leave: [...membership.leave] },
            today,
          )
        : 0,
    [data, hours, daysOff, membership, today],
  );

  const apply = (): void => {
    if (!model) return;
    setApplying({ kind: "reading" });
    send({ type: "applyShared", edits: applyEditsOf(model, daysOff, membership, hours) });
  };

  const state: SharedCapacityState["state"] = !model
    ? error !== undefined && !data
      ? "error"
      : "reading"
    : model.people.length === 0
      ? "empty"
      : "ready";

  return {
    state,
    model,
    edited:
      Object.keys(daysOff).length > 0 ||
      Object.keys(hours).length > 0 ||
      membership.join.length + membership.leave.length > 0,
    changes,
    bars,
    membership,
    join: (edit) => setMembership((cur) => withJoin(cur, edit)),
    undoJoin: (edit) => setMembership((cur) => withoutJoin(cur, edit)),
    leave: (edit) => {
      // Out of one sprint only: the hours typed there go too.
      if (edit.onlyThis)
        dropBar({ personId: edit.personId, teamId: edit.teamId, sprintId: edit.fromSprintId });
      setMembership((cur) => withLeave(cur, edit));
    },
    addDaysOff: addOff,
    changeDaysOff: changeOff,
    removeDaysOff: removeOff,
    checkDaysOff: checkOff,
    discard: () => {
      setDaysOff({});
      setMembership(NO_MEMBERSHIP_EDITS);
      putHours({});
    },
    apply,
    dialog: applying
      ? {
          state: applying,
          labels: applyLabelsOf(sprints ?? [], names, model?.activities, photos),
          targetNotes:
            applying.kind === "preview" && shown
              ? targetNotesOf({
                  data: shown,
                  today,
                  diffs: applying.diffs,
                  hoursEdits: hours,
                  daysOff,
                })
              : [],
        }
      : undefined,
    resolveConflict: (diff, choice) => {
      if (choice === "keep") return; // held already: the next Apply reads the value now in Azure DevOps as "old"
      const next = withoutConflict({ hours: heldHours.current, daysOff }, diff);
      putHours(next.hours);
      setDaysOff(next.daysOff);
      send({ type: "sharedNeeded" });
    },
    confirm: () => {
      if (applying?.kind !== "preview") return;
      const label = applyLabelsOf(sprints ?? [], names, undefined, photos);
      setApplying({
        kind: "writing",
        done: 0,
        total: applying.diffs.length,
        lines: applying.diffs.map((d) => ({
          label: `${label.team(d.teamId)} · ${label.sprint(d.teamId, d.sprintId)} · ${label.person(d.personId)}`,
          done: false,
          key: JSON.stringify([d.teamId, d.sprintId, d.personId]),
        })),
      });
      send({ type: "confirmApply" });
    },
    cancel: () => {
      if (applying?.kind === "preview" || applying?.kind === "reading")
        send({ type: "cancelApply" });
      setApplying(undefined);
    },
    retry: () => send({ type: "sharedNeeded" }),
    onHost,
  };
}
