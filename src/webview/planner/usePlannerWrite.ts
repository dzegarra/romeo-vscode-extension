// What the host says about a write and the lock (032 T027; old `usePlannerWrite`): the lock, the items whose write waits
// for Azure DevOps, the progress, the change log and the dialogs a move waits on. The page's messages go through `send`.
import { useCallback, useRef, useState } from "react";
import type { Day } from "../../core/planner/dates.ts";
import type { ReleaseChoices } from "../../core/planner/releaseMove.ts";
import type { ReleaseParts } from "../components/ReleaseMoveDialog/ReleaseMoveDialog.tsx";
import { DEFAULT_LOCK_MINUTES } from "../../core/planner/lock.ts";
import type {
  ChangeGroup,
  MoveDialogData,
  PlannerHostMessage,
  PlannerMessage,
  ReleaseDialogData,
  SprintDialogData,
  SprintEntry,
} from "../plannerProtocol.ts";
import type { SprintAt } from "./sprintCells.tsx";

export interface WriteState {
  /** The plan is locked: nothing can be dragged (the host enforces it too). */
  locked: boolean;
  /** Whole minutes before the lock; kept while locked, for the footer line as it fades out. */
  minutesLeft: number;
  /** Items whose write waits: a pending mark on their cards. */
  pending: ReadonlySet<number>;
  /** The write that runs: the footer says "Writing · 2 of 5…". */
  progress?: { group: string; done: number; total: number; what?: "sprints" | "move" | "split" };
  /** The move or split dialog of another release (041). */
  release: {
    data: ReleaseDialogData;
    seq: number;
    parts?: ReleaseParts;
    /** "Move" was sent: the host reads again, then closes the dialog or answers. */
    checking?: boolean;
    error?: string;
  } | null;
  /** The sprint dialog (040); `seq` is new with each one the host opens. */
  sprints: { data: SprintDialogData; seq: number; error?: string } | null;
  /** The projected sprint whose dialog is being read. */
  opening?: SprintAt;
  /** The sprints a running creation makes: `count` projected ones of the cadence from `start`, or those of `starts`. */
  creating?: SprintAt & { count: number; starts?: Day[] };
  groups: readonly ChangeGroup[];
  /** The move that waits for `confirmMove` or `cancelMove`. */
  dialog: MoveDialogData | null;
  /** The last move written without the dialog, while its message shows (059/FR-013). */
  moved: { group: string; id: number; sprint: string } | null;
}

export interface PlannerWrite extends WriteState {
  /** The footer line of the write, or empty. */
  text: string;
  /** Feed it every host message: it keeps what is about writes and returns false for any other. */
  onHost: (message: PlannerHostMessage) => boolean;
  setLocked: (locked: boolean) => void;
  drop: (id: number, lane: string, day: number) => void;
  /** A Feature card dropped `day - grabDay` away: its unstarted items shift by sprints (FR-005). */
  dropFeature: (featureId: number, lane: string, grabDay: number, day: number) => void;
  /** Requirements or bugs dropped on a Feature card: it becomes their parent (033 FR-007). */
  dropOnFeature: (ids: number[], featureId: number, lane: string) => void;
  /** Several picked cards dropped on a day: each goes to the sprint of its own team (033 FR-010). */
  dropSeveral: (ids: number[], day: number) => void;
  confirm: () => void;
  cancel: () => void;
  undo: (group: string) => void;
  openSprints: (cadence: string, start: Day) => void;
  createSprints: (drafts: SprintEntry[]) => void;
  cancelSprints: () => void;
  /** The plan with the created sprints is shown. */
  doneCreating: () => void;
  /** The message of `moved` went. */
  dismissMoved: () => void;
  releaseTarget: (path: string) => void;
  confirmRelease: (choices: ReleaseChoices, signature: string) => void;
  retryRelease: () => void;
  /** Closes the release dialog, or stops its write after the current item. */
  cancelRelease: () => void;
}

const NONE: ReadonlySet<number> = new Set();

export function writeText(progress: WriteState["progress"]): string {
  if (!progress) return "";
  const what = {
    sprints: "Creating sprints",
    move: "Moving",
    split: "Splitting",
    write: "Writing",
  }[progress.what ?? "write"];
  return `${what} · ${String(progress.done)} of ${String(progress.total)}…`;
}

export function usePlannerWrite(send: (message: PlannerMessage) => void): PlannerWrite {
  const [state, setState] = useState<WriteState>({
    locked: true,
    minutesLeft: DEFAULT_LOCK_MINUTES,
    pending: NONE,
    groups: [],
    dialog: null,
    moved: null,
    sprints: null,
    release: null,
  });
  /** What "Create" sent: the creation the next progress of sprints is about. */
  const sent = useRef<WriteState["creating"]>(undefined);
  const seq = useRef(0);

  const onHost = useCallback((m: PlannerHostMessage): boolean => {
    switch (m.type) {
      case "lockState":
        setState((s) => ({
          ...s,
          locked: m.locked,
          ...(m.locked ? { moved: null, sprints: null, release: null, opening: undefined } : {}),
          ...(m.remainingMinutes === undefined ? {} : { minutesLeft: m.remainingMinutes }),
        }));
        return true;
      case "pending":
        setState((s) => ({
          ...s,
          pending: new Set(m.ids),
          // The write is over when nothing waits.
          ...(m.ids.length === 0 ? { progress: undefined } : {}),
        }));
        return true;
      case "writeProgress":
        setState((s) => ({
          ...s,
          progress: {
            group: m.group,
            done: m.done,
            total: m.total,
            ...(m.what ? { what: m.what } : {}),
          },
          ...(m.what === "sprints" && sent.current ? { creating: sent.current } : {}),
        }));
        return true;
      case "changes":
        setState((s) => ({ ...s, groups: m.groups }));
        return true;
      case "moveDialog":
        setState((s) => ({ ...s, dialog: m.dialog }));
        return true;
      case "moved":
        setState((s) =>
          s.locked ? s : { ...s, moved: { group: m.group, id: m.id, sprint: m.sprint } },
        );
        return true;
      case "sprintDialog": {
        const next = m.dialog ? { data: m.dialog, seq: ++seq.current } : null;
        setState((s) => ({ ...s, sprints: next, opening: undefined }));
        return true;
      }
      case "releaseDialog": {
        const data = m.dialog;
        setState((s) => {
          if (!data) return { ...s, release: null };
          // The same dialog read again keeps what was answered; the page keeps the lead's choices.
          const same =
            s.release?.data.mode === data.mode &&
            s.release.data.family.rootId === data.family.rootId;
          return {
            ...s,
            release: {
              data,
              seq: same ? s.release!.seq : ++seq.current,
              ...(same && s.release!.parts ? { parts: s.release!.parts } : {}),
            },
          };
        });
        return true;
      }
      case "releaseParts": {
        const parts: ReleaseParts =
          "error" in m
            ? { target: m.target, error: m.error }
            : { target: m.target, candidates: m.candidates };
        setState((s) => (s.release ? { ...s, release: { ...s.release, parts } } : s));
        return true;
      }
      // The page shows it too; with the dialog open it is said there.
      case "error":
        setState((s) => ({
          ...s,
          opening: undefined,
          ...(s.sprints ? { sprints: { ...s.sprints, error: m.message } } : {}),
          ...(s.release?.checking
            ? { release: { ...s.release, checking: false, error: m.message } }
            : {}),
        }));
        return false;
      default:
        return false;
    }
  }, []);

  const doneCreating = useCallback(() => {
    sent.current = undefined;
    setState((s) => (s.creating ? { ...s, creating: undefined } : s));
  }, []);

  const progress = state.progress;
  return {
    ...state,
    text: writeText(progress),
    onHost,
    setLocked: (locked) => send({ type: locked ? "lock" : "unlock" }),
    drop: (id, lane, day) => send({ type: "drop", id, lane, day }),
    dropFeature: (featureId, lane, grabDay, day) =>
      send({ type: "dropFeature", featureId, lane, grabDay, day }),
    dropOnFeature: (ids, featureId, lane) => send({ type: "dropOnFeature", ids, featureId, lane }),
    dropSeveral: (ids, day) => send({ type: "dropSeveral", ids, day }),
    confirm: () => {
      setState((s) => ({ ...s, dialog: null }));
      send({ type: "confirmMove" });
    },
    cancel: () => {
      setState((s) => ({ ...s, dialog: null }));
      send({ type: "cancelMove" });
    },
    undo: (group) => {
      setState((s) => (s.moved?.group === group ? { ...s, moved: null } : s));
      send({ type: "undo", group });
    },
    openSprints: (cadence, start) => {
      setState((s) => ({ ...s, opening: { cadence, start } }));
      send({ type: "openSprints", cadence, start });
    },
    createSprints: (drafts) => {
      sent.current = state.sprints
        ? {
            cadence: state.sprints.data.cadence,
            start: state.sprints.data.from,
            count: drafts.length,
            // A drop's sprints may not be adjacent.
            ...(state.sprints.data.starts
              ? { starts: state.sprints.data.starts.slice(0, drafts.length) }
              : {}),
          }
        : undefined;
      setState((s) => (s.sprints ? { ...s, sprints: { ...s.sprints, error: undefined } } : s));
      send({ type: "createSprints", drafts });
    },
    cancelSprints: () => {
      setState((s) => ({ ...s, sprints: null }));
      send({ type: "cancelSprints" });
    },
    doneCreating,
    dismissMoved: () => setState((s) => ({ ...s, moved: null })),
    releaseTarget: (path) => {
      // Asked again after an error: the dialog waits for the new answer.
      setState((s) =>
        s.release ? { ...s, release: { ...s.release, parts: undefined, error: undefined } } : s,
      );
      send({ type: "releaseTarget", path });
    },
    confirmRelease: (choices, signature) => {
      setState((s) =>
        s.release ? { ...s, release: { ...s.release, checking: true, error: undefined } } : s,
      );
      send({ type: "confirmRelease", choices, signature });
    },
    retryRelease: () => send({ type: "retryRelease" }),
    cancelRelease: () => {
      setState((s) => ({ ...s, release: null }));
      send({ type: "cancelRelease" });
    },
  };
}
