import type { Suggestion, DismissVerdict } from "../../../core/planner/suggestions/types.ts";
import { KIND_LABEL } from "../../../core/planner/suggestions/types.ts";
import { Button } from "../Button/Button.tsx";
import { timeText } from "../ChangeLogPanel/ChangeLogPanel.tsx";
import { cx } from "../cx.ts";
import { RadioField } from "../Field/ChoiceFields.tsx";
import { LoadMeter, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import { Menu, MenuItem } from "../Menu/Menu.tsx";
import type { MoveDialogLine } from "../MoveDialog/MoveDialog.tsx";
import { Glyph } from "../icons.tsx";
import s from "./SuggestionCard.module.css";

/** The load of one person in the sprint of a change of person, before and after it. */
export interface SuggestionLoad {
  name: string;
  before: LoadMeterModel;
  after: LoadMeterModel;
}

export interface SuggestionCardProps {
  suggestion: Suggestion;
  selected?: boolean;
  /** The index of the chosen option. */
  chosen?: number;
  /** The exact writes of the chosen option; none yet: "Reading…". */
  lines?: readonly MoveDialogLine[];
  /** Why the chosen option cannot be applied now: said instead of the writes. */
  refusal?: string;
  /** The writes are not the ones listed before: nothing was written. */
  changed?: boolean;
  /** A change of person: the load of both people. */
  loads?: readonly SuggestionLoad[];
  /** The plan is locked: nothing that writes can be pressed. */
  locked?: boolean;
  /** The chosen option is being written. */
  applying?: boolean;
  /** When the chosen option was applied: the card is dashed and has no actions. */
  appliedAt?: number;
  onSelect?: () => void;
  onOption?: (index: number) => void;
  onApply?: () => void;
  /** "Open Split…" or "Move to another release…". */
  onSecondary?: () => void;
  onDismiss?: (verdict: DismissVerdict) => void;
}

const SECONDARY = {
  split: { label: "Open Split…", locked: "Edit plan to split" },
  moveRelease: { label: "Move to another release…", locked: "Edit plan to move" },
} as const;

const VERDICTS = [
  ["notNow", "Not now", "Right, but not at this moment"],
  ["wrong", "Wrong", "It should not have been suggested"],
] as const;

/**
 * One suggestion: its number (the pin on the board), its kind and title. Selected, it says why, offers the options (the
 * chosen one lists exactly what it writes), Dismiss, and Apply or the button that takes its place.
 */
export function SuggestionCard({
  suggestion,
  selected = false,
  chosen = 0,
  lines,
  refusal,
  changed,
  loads,
  locked = false,
  applying = false,
  appliedAt,
  onSelect,
  onOption,
  onApply,
  onSecondary,
  onDismiss,
}: SuggestionCardProps) {
  const { n, kind, why, options } = suggestion;
  const applied = appliedAt !== undefined;
  const open = selected && !applied;
  const option = options[chosen];
  const title = (applied ? option?.text : undefined) ?? suggestion.title;
  const impact = applied ? "" : (option?.impact.join(" · ") ?? "");
  const secondary = suggestion.secondary && SECONDARY[suggestion.secondary.type];

  const head = (
    <span className={s.headBody}>
      <span className={s.headRow}>
        <span className={cx(s.pin, selected && !applied && s.pinOn)} aria-hidden="true">
          {n}
        </span>
        <span className={s.kind}>{KIND_LABEL[kind]}</span>
        {impact && <span className={s.impact}>{impact}</span>}
      </span>
      <span className={s.title}>{title}</span>
    </span>
  );

  return (
    <article
      className={cx(s.card, open && s.selected, applied && s.applied)}
      aria-label={`Suggestion ${String(n)}`}
    >
      {applied ? (
        head
      ) : (
        <div className={s.head}>
          <Button variant="raw" folds={open ? "open" : "closed"} onClick={onSelect}>
            {head}
          </Button>
        </div>
      )}
      {open && (
        <>
          <span className={s.why}>{why}</span>
          {options.length > 0 && (
            <RadioField
              label={`Ways to fix suggestion ${String(n)}`}
              hideLabel
              className={s.options}
              disabled={applying}
              value={String(chosen)}
              onValueChange={(value) => onOption?.(Number(value))}
              options={options.map((each, index) => ({
                value: String(index),
                label: (
                  <span className={s.option}>
                    <span>{each.text}</span>
                    {index === chosen && <Writes lines={lines} refusal={refusal} />}
                  </span>
                ),
              }))}
            />
          )}
          {options.length === 0 && refusal !== undefined && (
            <span className={s.refusal}>{refusal}</span>
          )}
          {loads && loads.length > 0 && (
            <div className={s.loads} role="group" aria-label="Load before and after">
              {loads.map((load) => (
                <div key={load.name} className={s.load}>
                  <span className={s.person}>{load.name}</span>
                  <LoadMeter model={load.before} />
                  <span role="img" aria-label="after the change">
                    →
                  </span>
                  <LoadMeter model={load.after} />
                </div>
              ))}
            </div>
          )}
          {changed && (
            <span className={s.changed} role="status">
              The writes changed since the card listed them: check them again.
            </span>
          )}
          <div className={s.foot}>
            <Menu
              compact
              label="Dismiss"
              className={s.menu}
              trigger={
                <Button variant="secondary" compact disabled={applying}>
                  Dismiss
                  <Glyph name="chevron-down" size={12} />
                </Button>
              }
            >
              {VERDICTS.map(([verdict, label, hint]) => (
                <MenuItem key={verdict} onSelect={() => onDismiss?.(verdict)}>
                  <span className={s.verdict}>{label}</span>
                  <span className={s.hint}>{hint}</span>
                </MenuItem>
              ))}
            </Menu>
            <span className={s.right}>
              {secondary ? (
                <Button variant="primary" compact disabled={locked} onClick={onSecondary}>
                  {locked ? secondary.locked : secondary.label}
                </Button>
              ) : (
                options.length > 0 && (
                  <Button
                    variant="primary"
                    compact
                    busy={applying}
                    busyLabel="Applying…"
                    disabled={!applying && (locked || refusal !== undefined || lines === undefined)}
                    title={
                      locked
                        ? "Edit plan first: applying writes to Azure DevOps"
                        : "Writes only what is listed, as one group in Changes (Undo)"
                    }
                    onClick={onApply}
                  >
                    {locked ? "Edit plan to apply" : "Apply"}
                  </Button>
                )
              )}
            </span>
          </div>
        </>
      )}
      {applied && (
        <span className={s.state}>Applied at {timeText(appliedAt)} · Undo in Changes</span>
      )}
    </article>
  );
}

/** What the chosen option writes, why it cannot, or that it is being read. */
function Writes({
  lines,
  refusal,
}: {
  lines: readonly MoveDialogLine[] | undefined;
  refusal: string | undefined;
}) {
  if (refusal !== undefined) return <span className={s.refusal}>{refusal}</span>;
  if (!lines) return <span className={s.reading}>Reading…</span>;
  return lines.map((line, index) => (
    <span key={`${line.label}|${line.text}|${String(index)}`} className={cx(s.line, s[line.tone])}>
      <span className={s.lineId}>{line.label}</span>
      <span>{line.text}</span>
    </span>
  ));
}
