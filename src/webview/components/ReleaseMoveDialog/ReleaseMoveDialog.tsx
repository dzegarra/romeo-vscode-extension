import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { PartCandidate } from "../../../core/planner/releaseFamily.ts";
import {
  planRelease,
  type PartChoice,
  type ReleaseChoices,
  type ReleaseFamily,
  type ReleasePlan,
  type ReleaseTarget,
} from "../../../core/planner/releaseMove.ts";
import { samePath } from "../../../core/sprints/paths.ts";
import type { ReleaseDialogData } from "../../plannerProtocol.ts";
import { Banner } from "../Banner/Banner.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { Modal } from "../Modal/Modal.tsx";
import { PartRow } from "../PartRow/PartRow.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { Skeleton } from "../Skeleton/Skeleton.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import { TargetPicker } from "../TargetPicker/TargetPicker.tsx";
import type { TypeInfo } from "../types.ts";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert/alert.tsx";
import s from "./ReleaseMoveDialog.module.css";

/** The host's `releaseParts` answer. */
export type ReleaseParts =
  | { target: string; candidates: PartCandidate[] }
  | { target: string; error: string };

export interface ReleaseMoveDialogProps {
  data: ReleaseDialogData;
  /** The last answer about a target; the one of another target is ignored. */
  parts?: ReleaseParts | undefined;
  /** "Move" was pressed and the host is reading the items again. */
  checking?: boolean;
  /** Why the host did not write after "Move". */
  error?: string | undefined;
  /** The colour and icon of a type, by name. */
  typeOf: (name: string) => TypeInfo;
  /** A target was picked (again, after "Try again"). */
  onTarget: (path: string) => void;
  onConfirm: (choices: ReleaseChoices, signature: string) => void;
  /** "Try again" on items that could not be read. */
  onRetry: () => void;
  onCancel: () => void;
  /** Stories: the target picked on open. */
  defaultTarget?: string;
}

/** "a, b and c". */
const andList = (parts: readonly string[]): string =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)!}`;

/** Why nothing under the item can move: the text of the box. */
function nothingText(family: ReleaseFamily): string {
  const root = family.items.find((i) => i.id === family.rootId);
  if (!root) return "This item cannot be moved.";
  if (root.work === "finished") {
    return `This ${root.type} is finished, and finished work stays where it is.`;
  }
  const group = root.level === "group";
  const children = family.items.filter(
    (i) =>
      i.parentId === root.id &&
      (group ? i.level === "card" : i.level === "requirement" || i.level === "bug"),
  );
  const out = children.some((i) => i.work === "unstarted" && !i.inRelease);
  const whys = ["started", "finished", ...(out ? [`already out of ${family.releaseName}`] : [])];
  const first = children[0];
  if (!first) return `No work of this ${root.type} is left to move.`;
  const many = (group ? family.levelNames.card : family.levelNames.requirement) ?? `${first.type}s`;
  const who =
    children.length === 1
      ? `The 1 ${first.type} of this ${root.type} is`
      : `The ${String(children.length)} ${many} of this ${root.type} are`;
  const last = whys.pop()!;
  return `${who} ${whys.join(", ")} or ${last}, and that work stays where it is.`;
}

function Lines({ plan }: { plan: ReleasePlan }) {
  return (
    <div>
      <span className={s.label}>What happens</span>
      <ul className={s.lines}>
        {plan.lines.map((line) => (
          <li
            key={`${line.label}|${line.text}`}
            className={cx(
              s.line,
              line.tone === "warn" && s.amber,
              line.tone === "error" && s.red,
              line.tone === "muted" && s.quiet,
            )}
          >
            <span className={s.key}>{line.label}</span>
            <span>{line.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Move to another release" (041/FR-002, FR-010, FR-012): the target, the parts, what happens and one Move. */
export function ReleaseMoveDialog({
  data,
  parts,
  checking,
  error,
  typeOf,
  onTarget,
  onConfirm,
  onRetry,
  onCancel,
  defaultTarget,
}: ReleaseMoveDialogProps) {
  const { family, targets } = data;
  const [picked, setPicked] = useState(defaultTarget ?? "");
  const [choices, setChoices] = useState<Record<number, PartChoice>>({});
  const root = family.items.find((i) => i.id === family.rootId);
  const row = targets.find((t) => t.pickable && samePath(t.path, picked));
  const answer = row && parts && samePath(parts.target, row.path) ? parts : undefined;
  const candidates = answer && "candidates" in answer ? answer.candidates : undefined;
  const failed = answer && "error" in answer ? answer.error : undefined;
  const loading = row !== undefined && answer === undefined;

  const target: ReleaseTarget | undefined = useMemo(
    () =>
      row && candidates
        ? {
            path: row.path,
            name: row.name,
            ...(row.start === undefined ? {} : { start: row.start }),
            ...(row.end === undefined ? {} : { end: row.end }),
            candidates,
          }
        : undefined,
    [row, candidates],
  );
  const asked: ReleaseChoices = useMemo(
    () => ({ target: target?.path ?? "", parts: choices }),
    [target, choices],
  );
  const plan = useMemo(() => planRelease(family, target, asked), [family, target, asked]);

  // The focus goes back to where it was when the dialog goes.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(
    () => () => {
      requestAnimationFrame(() => {
        if (opener?.isConnected && document.activeElement === document.body) opener.focus();
      });
    },
    [opener],
  );

  const unreadable = family.unreadable ?? [];
  // Known on open: no target is asked for.
  const nothing = plan.blocked === "nothingToMove";
  const onlyClose = nothing && !target;

  let body: ReactNode = null;
  if (unreadable.length === 0) {
    if (nothing) {
      body = (
        <div className={s.box}>
          <b>There is nothing to move</b>
          <span>{nothingText(family)}</span>
        </div>
      );
    } else if (loading) {
      body = (
        <>
          <div>
            <span className={s.label}>In {row.name}</span>
            <div className={s.bones}>
              <Skeleton width="62%" height="var(--space-3)" />
            </div>
          </div>
          <div>
            <span className={s.label}>What happens</span>
            <div className={s.bones}>
              <Skeleton width="70%" height="var(--space-3)" />
              <Skeleton width="48%" height="var(--space-3)" />
              <Skeleton width="62%" height="var(--space-3)" />
            </div>
          </div>
        </>
      );
    } else if (target) {
      body = (
        <>
          {plan.parts.length > 0 && (
            <div>
              <span className={s.label}>In {target.name}</span>
              {plan.parts.map((part) => {
                const original = family.items.find((i) => i.id === part.id)!;
                const level = original.level === "group" ? "group" : "card";
                return (
                  <PartRow
                    key={`${target.path}|${String(part.id)}`}
                    part={part}
                    original={original}
                    type={typeOf(part.type)}
                    plural={family.levelNames[level] ?? `${part.type}s`}
                    targetName={target.name}
                    chosen={choices[part.id] !== undefined}
                    onChoose={(choice) => {
                      if (!checking) setChoices((all) => ({ ...all, [part.id]: choice }));
                    }}
                  />
                );
              })}
            </div>
          )}
          {plan.lines.length > 0 && <Lines plan={plan} />}
        </>
      );
    } else if (!row && targets.some((t) => t.pickable)) {
      body = <p className={s.wait}>Choose where the work goes to see what moves.</p>;
    }
  }

  const [writes, group] = plan.summary.split(" · ");

  return (
    <Modal
      className={s.dialog}
      title="Move to another release"
      {...(root
        ? {
            description: (
              <span className={s.sub}>
                <RefBadge kind="item" type={typeOf(root.type)} id={root.id} />
                <span className={s.name} title={root.title}>
                  {root.title}
                </span>
              </span>
            ),
          }
        : {})}
      onClose={onCancel}
      dismissOnBackdrop={false}
      footer={
        <>
          <p className={s.summary} role="status">
            {checking ? (
              <>
                <Spinner />
                Checking the items again…
              </>
            ) : loading ? (
              <>
                <Spinner />
                Reading {row.name}…
              </>
            ) : writes ? (
              <span>
                <b>{writes}</b> · {group}
              </span>
            ) : null}
          </p>
          <Button variant="secondary" onClick={onCancel}>
            {onlyClose ? "Close" : "Cancel"}
          </Button>
          {!onlyClose && (
            <Button
              variant="primary"
              disabled={checking || plan.blocked !== undefined}
              onClick={() => onConfirm(asked, plan.signature)}
            >
              Move
            </Button>
          )}
        </>
      }
    >
      <div className={s.body}>
        {data.changed && (
          <Alert variant="warning" role="status" className={s.changed}>
            <Glyph name="alert-triangle" size={16} />
            <div>
              <AlertTitle>The items changed while this was open</AlertTitle>
              <AlertDescription>
                Nothing was written. This is the new plan: check it, then press Move again.
              </AlertDescription>
            </div>
          </Alert>
        )}
        {error && <Banner kind="alerts" title="Nothing was written" text={error} />}
        {unreadable.length > 0 && (
          <Banner
            kind="alerts"
            title={`${String(unreadable.length)} ${unreadable.length === 1 ? "item" : "items"} under this ${root?.type ?? "item"} could not be read`}
            text={`${andList(unreadable.map((id) => `#${String(id)}`))}. A move now would leave ${
              unreadable.length === 1 ? "it" : "them"
            } behind.`}
            actionLabel="Try again"
            onAction={onRetry}
          />
        )}
        {!onlyClose && (
          <TargetPicker
            targets={targets}
            value={row?.path}
            disabled={unreadable.length > 0}
            onChange={(path) => {
              // The host is reading what was confirmed: nothing changes until it answers.
              if (checking || (row && samePath(row.path, path))) return;
              setPicked(path);
              setChoices({});
              onTarget(path);
            }}
          />
        )}
        {failed !== undefined && row && (
          <Banner
            kind="alerts"
            title={`${row.name} could not be read`}
            text={`${failed.replace(/\.?$/, ".")} Nothing was written.`}
            actionLabel="Try again"
            onAction={() => onTarget(row.path)}
          />
        )}
        {body}
      </div>
    </Modal>
  );
}
