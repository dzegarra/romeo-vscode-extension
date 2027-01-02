import type {
  DismissVerdict,
  Suggestion,
  SuggestionKind,
  SuggestionList,
  SuggestionStats,
} from "../../../core/planner/suggestions/types.ts";
import { KIND_LABEL, KIND_ORDER } from "../../../core/planner/suggestions/types.ts";
import { Button } from "../Button/Button.tsx";
import { Chip } from "../Chip/Chip.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import { Glyph } from "../icons.tsx";
import { SuggestionCard, type SuggestionCardProps } from "../SuggestionCard/SuggestionCard.tsx";
import s from "./SuggestionsPanel.module.css";

/** The card that is open: which option is chosen and what the card is told about it. */
export type SelectedSuggestion = Pick<
  SuggestionCardProps,
  "lines" | "refusal" | "changed" | "loads" | "applying"
> & {
  key: string;
  /** The index of the chosen option. */
  option: number;
};

/** A suggestion applied since the last load: its card stays on top. */
export interface AppliedSuggestion {
  suggestion: Suggestion;
  option: number;
  /** Milliseconds since the epoch. */
  at: number;
}

export interface SuggestionsPanelProps {
  list: SuggestionList;
  /** The chip that is on; left out: All. A kind with no suggestion shows All. */
  kind?: SuggestionKind;
  /** The keys of a pin's light bulb: only those are listed, with "Showing N here". */
  only?: readonly string[];
  selected?: SelectedSuggestion;
  applied?: readonly AppliedSuggestion[];
  /** The plan is locked: nothing that writes can be pressed. */
  locked?: boolean;
  /** A chip: a kind, or All (none). It also ends the pin filter. */
  onKind?: (kind?: SuggestionKind) => void;
  /** The x of "Showing N here". */
  onShowAll?: () => void;
  onSelect?: (key: string, option: number) => void;
  onApply?: (key: string, option: number) => void;
  onSecondary?: (key: string) => void;
  onDismiss?: (key: string, verdict: DismissVerdict) => void;
  /** "Retry" of a kind that could not be read. */
  onRetry?: (kind: SuggestionKind) => void;
  /** The close button and Escape. */
  onClose?: () => void;
}

const UNREAD: Record<SuggestionKind, string> = {
  dependency: "Dependencies could not be read, so no Dependency suggestions.",
  capacity: "Capacity could not be read, so no Capacity suggestions.",
  parent: "Child items could not be read, so no Parent suggestions.",
  fit: "Items could not be read, so no Release fit suggestions.",
};

function statsText({ applied, notNow, wrong }: SuggestionStats): string {
  const decided = applied + notNow + wrong;
  if (decided === 0) return "Nothing applied or dismissed yet.";
  return `you applied ${String(applied)} of ${String(decided)} · dismissed ${String(notNow)} as "not now", ${String(wrong)} as "wrong"`;
}

/**
 * The Suggestions sidebar of the Release planner, beside the board: title and count, the kind chips, what is being
 * read or could not be, the scrolling list of cards and the last 30 days. It fills the height of its slot.
 */
export function SuggestionsPanel({
  list,
  kind,
  only,
  selected,
  applied = [],
  locked = false,
  onKind,
  onShowAll,
  onSelect,
  onApply,
  onSecondary,
  onDismiss,
  onRetry,
  onClose,
}: SuggestionsPanelProps) {
  const { items, stats, reading, unread } = list;
  const counts = KIND_ORDER.map(
    (each) => [each, items.filter((item) => item.kind === each).length] as const,
  ).filter(([, count]) => count > 0);
  const on = only ? undefined : counts.find(([each]) => each === kind)?.[0];
  const listed = items.filter((item) =>
    only ? only.includes(item.key) : on === undefined || item.kind === on,
  );
  const chip = (label: string, count: number, pressed: boolean, value?: SuggestionKind) => (
    <Chip
      key={label}
      label={label}
      count={count}
      pressed={pressed}
      {...(pressed ? { color: "var(--link)" } : {})}
      onClick={() => onKind?.(value)}
    />
  );

  return (
    <aside
      className={s.panel}
      aria-label="Suggestions"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onClose?.();
      }}
    >
      <div className={s.head}>
        <div className={s.titleRow}>
          <h2 className={s.title}>Suggestions</h2>
          <span className={s.total}>{items.length}</span>
          <span className={s.close}>
            <Button variant="icon" compact icon="x" label="Close" onClick={onClose} />
          </span>
        </div>
        {items.length > 0 && (
          <div className={s.chips} role="group" aria-label="Kinds">
            {chip("All", items.length, !only && on === undefined)}
            {counts.map(([each, count]) => chip(KIND_LABEL[each], count, on === each, each))}
            {only && (
              <Chip
                label={`Showing ${String(listed.length)} here`}
                color="var(--link)"
                removeLabel="Show all suggestions"
                onRemove={() => onShowAll?.()}
              />
            )}
          </div>
        )}
      </div>
      {reading && (
        <div className={s.note} role="status">
          <Spinner size={12} />
          <span>Reading capacity and child items…</span>
        </div>
      )}
      {unread.map((each) => (
        <div key={each} className={`${s.note} ${s.failed}`} role="alert">
          <Glyph name="alert-triangle" size={14} />
          <span>{UNREAD[each]}</span>
          <Button variant="link" compact onClick={() => onRetry?.(each)}>
            Retry
          </Button>
        </div>
      ))}
      <div className={s.list}>
        {applied.map(({ suggestion, option, at }) => (
          <SuggestionCard
            key={`applied|${suggestion.key}|${String(at)}`}
            suggestion={suggestion}
            chosen={option}
            appliedAt={at}
          />
        ))}
        {items.length === 0 && applied.length === 0 && !reading && (
          <div className={s.empty}>
            <b>Nothing to suggest</b>
            {unread.length === 0 && <span>No problem was found in this plan.</span>}
          </div>
        )}
        {listed.map((suggestion) => {
          const open = selected?.key === suggestion.key ? selected : undefined;
          const option = open?.option ?? 0;
          const { key } = suggestion;
          return (
            <SuggestionCard
              {...open}
              key={key}
              suggestion={suggestion}
              selected={open !== undefined}
              chosen={option}
              locked={locked}
              onSelect={() => onSelect?.(key, option)}
              onOption={(index) => onSelect?.(key, index)}
              onApply={() => onApply?.(key, option)}
              onSecondary={() => onSecondary?.(key)}
              onDismiss={(verdict) => onDismiss?.(key, verdict)}
            />
          );
        })}
      </div>
      <div className={s.foot}>
        <b>Last 30 days</b> · {statsText(stats)}
      </div>
    </aside>
  );
}
