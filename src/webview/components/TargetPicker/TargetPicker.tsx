import { useId, useState, type CSSProperties } from "react";
import { daySpan, type TargetRow } from "../../../core/planner/releaseTargets.ts";
import { samePath } from "../../../core/sprints/paths.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { Marked } from "../PickerPopover/Marked.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import { ComboboxItem } from "../ui/combobox/combobox.tsx";
import { ReleaseCombobox } from "./ReleaseCombobox.tsx";
import c from "./ReleaseCombobox.module.css";
import s from "./TargetPicker.module.css";

export interface TargetPickerProps {
  /** The iteration tree in tree order; left out while it is read. */
  targets?: readonly TargetRow[] | undefined;
  /** The path picked; none: nothing is chosen for the lead (041/FR-002). */
  value?: string | undefined;
  onChange?: (path: string) => void;
  /** The dialog cannot go on (its items could not be read). */
  disabled?: boolean;
  defaultOpen?: boolean;
  defaultQuery?: string;
}

/** "Release 2 \ Sprint 9": the path without the project. */
export function targetPath(path: string): string {
  const [first = "", ...rest] = path.split("\\");
  return rest.length > 0 ? rest.join(" \\ ") : first;
}

export const targetDates = (t: Pick<TargetRow, "start" | "end">): string =>
  t.start === undefined || t.end === undefined ? "No dates" : daySpan(t.start, t.end);

/** The rows of a search: the matches, and the grey iterations that hold them. */
function searched(targets: readonly TargetRow[], query: string) {
  if (!query) return targets.map((row) => ({ row, pick: row.pickable }));
  const shown: ({ row: TargetRow; pick: boolean } | undefined)[] = [];
  /** The depth above which a parent is still wanted by a match below. */
  let wanted = 0;
  for (let i = targets.length - 1; i >= 0; i--) {
    const row = targets[i]!;
    const match = row.pickable && row.name.toLowerCase().includes(query);
    const holds = row.depth < wanted;
    if (match || holds) {
      shown[i] = { row, pick: match };
      wanted = row.depth;
    }
  }
  return shown.filter((r) => r !== undefined);
}

/** Where the work goes (041/FR-002): the project's iteration tree, always unfolded, with dates and a search. */
export function TargetPicker({
  targets,
  value,
  onChange,
  disabled,
  defaultOpen = false,
  defaultQuery = "",
}: TargetPickerProps) {
  const labelId = useId();
  const valueId = useId();
  const chosen = targets?.find((t) => value !== undefined && samePath(t.path, value));
  const pickable = targets?.filter((t) => t.pickable) ?? [];
  const first = () => chosen ?? pickable.find((t) => !t.past) ?? pickable[0];
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState(defaultQuery);
  const [active, setActive] = useState(() => first()?.path ?? "");

  const words = query.trim().toLowerCase();
  const rows = searched(targets ?? [], words);
  const matches = rows.filter((r) => r.pick);
  const none = targets !== undefined && pickable.length === 0;

  const change = (next: string) => {
    setQuery(next);
    const found = searched(targets ?? [], next.trim().toLowerCase()).find((r) => r.pick);
    setActive((next.trim() ? found?.row.path : first()?.path) ?? "");
  };

  return (
    <div>
      <span id={labelId} className={s.label}>
        Target
      </span>
      <ReleaseCombobox
        labelledBy={`${labelId} ${valueId}`}
        listLabel="Iterations"
        disabled={disabled || targets === undefined || none}
        chevron={targets !== undefined && !none}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setQuery("");
          setActive(first()?.path ?? "");
        }}
        search="Search iterations"
        query={query}
        onQueryChange={change}
        {...(words ? { count: `${String(matches.length)} of ${String(pickable.length)}` } : {})}
        active={active}
        onActiveChange={setActive}
        value={
          <>
            {targets === undefined ? (
              <Spinner />
            ) : (
              <span className={c.glyph}>
                <Glyph name="calendar" size={14} />
              </span>
            )}
            <span id={valueId} className={cx(c.name, !chosen && c.muted)}>
              {targets === undefined
                ? "Reading the iterations…"
                : none
                  ? "No other iteration"
                  : chosen
                    ? targetPath(chosen.path)
                    : "Choose an iteration"}
            </span>
            {chosen && <span className={c.detail}>{targetDates(chosen)}</span>}
          </>
        }
      >
        {matches.length === 0 ? (
          <p className={s.empty} role="status">
            No iteration matches “{query.trim()}”.{" "}
            <Button variant="link" compact inline onClick={() => change("")}>
              Clear the search
            </Button>
          </p>
        ) : (
          rows.map(({ row, pick }) => (
            <ComboboxItem
              key={row.path}
              value={row.path}
              disabled={!pick}
              onSelect={() => {
                setOpen(false);
                setQuery("");
                onChange?.(row.path);
              }}
            >
              <span className={s.indent} style={{ "--depth": row.depth } as CSSProperties} />
              <span className={c.name}>
                <Marked text={row.name} words={words && pick ? [words] : []} />
              </span>
              {row.depth > 0 && <span className={c.detail}>{targetDates(row)}</span>}
              {row.past && <span className={c.detail}>past</span>}
              {chosen === row && (
                <span className={c.tick}>
                  <Glyph name="check" size={14} />
                </span>
              )}
            </ComboboxItem>
          ))
        )}
      </ReleaseCombobox>
      {none && (
        <p className={s.hint}>
          Every iteration of the project is in the release shown. Create another one in Azure
          Boards, then open this again.
        </p>
      )}
    </div>
  );
}
