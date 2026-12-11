import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Day } from "../../core/planner/dates.ts";
import {
  NO_MEMBERSHIP_EDITS,
  withJoin,
  withLeave,
  withoutJoin,
  type JoinEdit,
  type LeaveEdit,
  type MembershipEdits,
} from "../../core/planner/people/participation.ts";
import type { PeriodEdit } from "../../core/planner/people/sharedSplit.ts";
import type { DayRange } from "../../core/team/daysOff.ts";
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
} from "../components/CapacityApplyDialog/CapacityApplyDialog.tsx";
import {
  applyEditsOf,
  applyLabelsOf,
  addDaysOff,
  buildSharedModel,
  checkDaysOff,
  demandNote,
  withMembership,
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
  /** The lead's period edits are held (Discard edits is shown). */
  edited: boolean;
  /** Save or Remove in the editor: one more period edit (add, change, remove) for the person. */
  save: (personId: string, edit: PeriodEdit) => void;
  /** Add a range to a person's days off (their whole list is then held until Apply). */
  addDaysOff: (personId: string, range: DayRange) => void;
  removeDaysOff: (personId: string, index: number) => void;
  /** What the adding row says about typed dates: end before start, parts beyond a team's last sprint. */
  checkDaysOff: (personId: string, range: DayRange) => { error?: string; beyond: string[] };
  /** The join and leave edits held until Apply (FR-018). */
  membership: MembershipEdits;
  /** Adds a person to a team's sprint only, or from that sprint on (a 0 h entry, then the split gives their share). */
  join: (edit: JoinEdit) => void;
  /** Takes back a join. */
  undoJoin: (edit: JoinEdit) => void;
  /** "Leave from a sprint on": the person's entries go off the pages from that sprint. */
  leave: (edit: LeaveEdit) => void;
  discard: () => void;
  /** Apply…: asks the host for the preview (`applyShared`); the Apply dialog answers it. */
  apply: () => void;
  /** The Apply dialog: undefined while it is closed. */
  dialog: { state: CapacityApplyState; labels: CapacityApplyLabels; note?: string } | undefined;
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
  const [edits, setEdits] = useState<Record<string, PeriodEdit[]>>({});
  const [daysOff, setDaysOff] = useState<Record<string, DayRange[]>>({});
  const [membership, setMembership] = useState<MembershipEdits>(NO_MEMBERSHIP_EDITS);
  const askedPast = useRef(false);
  const [applying, setApplying] = useState<CapacityApplyState | undefined>();
  const [note, setNote] = useState<string | undefined>();

  useEffect(() => {
    if (active) send({ type: "sharedNeeded", past: false });
  }, [active, send]);

  const release = releaseOf(plan);
  const releaseEnd = release?.end;
  const releaseName = release?.name;
  const names = useMemo(
    () => Object.fromEntries((capacity?.people ?? []).map((p) => [p.key, p.name])),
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
            edits,
            daysOff,
          })
        : undefined,
    [shown, today, releaseEnd, releaseName, names, capacity?.activities, edits, daysOff],
  );

  // A proposal for someone with nothing in the release needs their past sprints (FR-016): asked once.
  const needsPast = model?.people.some((p) => p.blocks.length === 0) ?? false;
  useEffect(() => {
    if (!active || !needsPast || askedPast.current || !data || data.pastCapacities.length > 0)
      return;
    askedPast.current = true;
    send({ type: "sharedNeeded", past: true });
  }, [active, needsPast, data, send]);

  const sprints = data?.sprints;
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
          setNote(demandNote(rest.demandKind));
          setApplying({ kind: "preview", ...sortedPreview(rest, sprints ?? []) });
          return true;
        }
        case "applyResult": {
          const { type: _type, ...rest } = m;
          setApplying({ kind: "result", ...rest });
          // The held edits were written: the page reads the capacities again (the host forgot its held ones).
          setEdits({});
          setDaysOff({});
          setMembership(NO_MEMBERSHIP_EDITS);
          send({ type: "sharedNeeded", past: askedPast.current });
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
    [applying?.kind, send, sprints],
  );
  const save: SharedCapacityState["save"] = useCallback((personId, edit) => {
    setEdits((cur) => ({ ...cur, [personId]: [...(cur[personId] ?? []), edit] }));
  }, []);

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
  const removeOff: SharedCapacityState["removeDaysOff"] = (personId, index) =>
    setDaysOff((cur) => ({ ...cur, [personId]: removeDaysOff(listOf(personId), index) }));
  const checkOff: SharedCapacityState["checkDaysOff"] = (personId, range) =>
    data ? checkDaysOff(data, personId, range) : { beyond: [] };

  const apply = (): void => {
    if (!model) return;
    setApplying({ kind: "reading" });
    send({ type: "applyShared", edits: applyEditsOf(model, daysOff, membership) });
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
      Object.keys(edits).length > 0 ||
      Object.keys(daysOff).length > 0 ||
      membership.join.length + membership.leave.length > 0,
    membership,
    join: (edit) => setMembership((cur) => withJoin(cur, edit)),
    undoJoin: (edit) => setMembership((cur) => withoutJoin(cur, edit)),
    leave: (edit) => setMembership((cur) => withLeave(cur, edit)),
    addDaysOff: addOff,
    removeDaysOff: removeOff,
    checkDaysOff: checkOff,
    save,
    discard: () => {
      setEdits({});
      setDaysOff({});
      setMembership(NO_MEMBERSHIP_EDITS);
    },
    apply,
    dialog: applying
      ? { state: applying, labels: applyLabelsOf(sprints ?? [], names), ...(note ? { note } : {}) }
      : undefined,
    confirm: () => {
      if (applying?.kind !== "preview") return;
      const label = applyLabelsOf(sprints ?? [], names);
      setApplying({
        kind: "writing",
        done: 0,
        total: applying.diffs.length,
        lines: applying.diffs.map((d) => ({
          label: `${label.team(d.teamId)} · ${label.sprint(d.teamId, d.sprintId)} · ${label.person(d.personId)}`,
          done: false,
        })),
      });
      send({ type: "confirmApply" });
    },
    cancel: () => {
      if (applying?.kind === "preview" || applying?.kind === "reading")
        send({ type: "cancelApply" });
      setApplying(undefined);
    },
    retry: () => send({ type: "sharedNeeded", past: askedPast.current }),
    onHost,
  };
}
