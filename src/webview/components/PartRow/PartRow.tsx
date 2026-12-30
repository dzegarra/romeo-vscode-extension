import { useId, useState } from "react";
import {
  titleStem,
  type FamilyItem,
  type PartCandidate,
} from "../../../core/planner/releaseFamily.ts";
import type { PartChoice, PartLine } from "../../../core/planner/releaseMove.ts";
import { samePath } from "../../../core/sprints/paths.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { ReleaseCombobox } from "../TargetPicker/ReleaseCombobox.tsx";
import c from "../TargetPicker/ReleaseCombobox.module.css";
import { TextField } from "../TextField/TextField.tsx";
import type { TypeInfo } from "../types.ts";
import { ComboboxItem } from "../ui/combobox/combobox.tsx";
import s from "./PartRow.module.css";

export interface PartRowProps {
  /** The row of `planRelease`: the original, its choice and what it can join. */
  part: PartLine;
  /** The original's team field value and Related links, which the suggestion comes from. */
  original: Pick<FamilyItem, "teamValue" | "related">;
  type: TypeInfo;
  /** The process's name of the level, plural. */
  plural: string;
  targetName: string;
  /** The lead chose it: no line explains a suggestion. */
  chosen?: boolean;
  onChoose?: (choice: PartChoice) => void;
  defaultOpen?: boolean;
}

const COPY = "copy";
const ITSELF = "itself";

/** What a part is picked among: those that could be it first (related, then same title), then the rest. */
function groups(
  part: PartLine,
  original: PartRowProps["original"],
): { could: { item: PartCandidate; why: string }[]; rest: PartCandidate[] } {
  const stem = titleStem(part.title);
  const why = (o: PartCandidate): string | undefined =>
    o.finished || !samePath(o.teamValue, original.teamValue)
      ? undefined
      : original.related.includes(o.id)
        ? "related"
        : titleStem(o.title) === stem
          ? "same title"
          : undefined;
  const could = part.options.flatMap((item) => {
    const reason = why(item);
    return reason ? [{ item, why: reason }] : [];
  });
  could.sort((a, b) => Number(a.why !== "related") - Number(b.why !== "related"));
  return { could, rest: part.options.filter((o) => why(o) === undefined) };
}

/** One part of a move or a split (041/FR-006 to FR-009): "joins #id title", "new copy" or "moves itself". */
export function PartRow({
  part,
  original,
  type,
  plural,
  targetName,
  chosen,
  onChoose,
  defaultOpen = false,
}: PartRowProps) {
  const sourceId = useId();
  const valueId = useId();
  const { choice, suggestion } = part;
  const current =
    choice === undefined
      ? ""
      : choice === "itself"
        ? ITSELF
        : "join" in choice
          ? String(choice.join)
          : COPY;
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(current);

  const joined =
    choice !== undefined && choice !== "itself" && "join" in choice
      ? part.options.find((o) => o.id === choice.join)
      : undefined;
  const title =
    choice !== undefined && choice !== "itself" && "copy" in choice ? choice.copy : undefined;

  const { could, rest } = groups(part, original);
  const words = query.trim().toLowerCase();
  const fits = (o: PartCandidate) =>
    o.title.toLowerCase().includes(words) || String(o.id).includes(words);

  const pick = (next: PartChoice) => {
    setOpen(false);
    onChoose?.(next);
  };
  const tick = (value: string) =>
    value === current && (
      <span className={c.tick}>
        <Glyph name="check" size={14} />
      </span>
    );
  const option = (item: PartCandidate, detail: string) => (
    <ComboboxItem key={item.id} value={String(item.id)} onSelect={() => pick({ join: item.id })}>
      <RefBadge kind="item" type={type} id={item.id} />
      <span className={cx(c.name, item.finished && c.muted)} title={item.title}>
        {item.title}
      </span>
      <span className={c.detail}>{detail}</span>
      {tick(String(item.id))}
    </ComboboxItem>
  );

  const linked =
    suggestion.kind === "one"
      ? original.related.includes(suggestion.id)
      : suggestion.kind === "several" && suggestion.ids.some((id) => original.related.includes(id));
  const suggested =
    !chosen && suggestion.kind === "one" && joined?.id === suggestion.id
      ? linked
        ? `Suggested: related to #${String(part.id)}.`
        : "Suggested: same title."
      : !chosen && choice === "itself"
        ? `No item for it in ${targetName} yet.`
        : undefined;

  const listed = could.filter((o) => fits(o.item));
  const others = rest.filter(fits);

  return (
    <div className={s.part}>
      <div className={s.source} id={sourceId}>
        <RefBadge kind="item" type={type} id={part.id} />
        <span className={c.name} title={part.title}>
          {part.title}
        </span>
      </div>
      <div className={s.control}>
        <ReleaseCombobox
          labelledBy={`${sourceId} ${valueId}`}
          listLabel={`Part of #${String(part.id)} ${part.title}`}
          ask={choice === undefined}
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            setQuery("");
            setActive(current);
          }}
          {...(part.options.length > 0 ? { search: `Search ${plural} in ${targetName}` } : {})}
          query={query}
          onQueryChange={setQuery}
          active={active}
          onActiveChange={setActive}
          value={
            <span id={valueId} className={s.value}>
              {joined ? (
                <>
                  <span className={c.muted}>Joins</span>
                  <RefBadge kind="item" type={type} id={joined.id} />
                  <span className={c.name} title={joined.title}>
                    {joined.title}
                  </span>
                </>
              ) : (
                <span className={cx(c.name, choice === undefined && c.muted)}>
                  {choice === undefined
                    ? "Choose what it joins"
                    : choice === "itself"
                      ? "Moves itself"
                      : "New copy"}
                </span>
              )}
            </span>
          }
        >
          {part.options.length === 0 && (
            <>
              <p className={c.note}>
                No {type.name} in {targetName}.
              </p>
              <div className={c.sep} />
            </>
          )}
          {listed.map((o) => option(o.item, o.why))}
          {listed.length > 0 && others.length > 0 && <div className={c.sep} />}
          {others.map((o) => option(o, o.finished ? "finished" : ""))}
          {listed.length + others.length > 0 && <div className={c.sep} />}
          <ComboboxItem value={COPY} onSelect={() => pick({ copy: title ?? part.title })}>
            <span className={c.name}>New copy</span>
            {tick(COPY)}
          </ComboboxItem>
          {part.canMoveItself && (
            <ComboboxItem value={ITSELF} onSelect={() => pick("itself")}>
              <span className={c.name}>Moves itself</span>
              {tick(ITSELF)}
            </ComboboxItem>
          )}
        </ReleaseCombobox>
        {suggested && <p className={s.hint}>{suggested}</p>}
        {suggestion.kind === "several" && choice === undefined && (
          <p className={cx(s.hint, s.amber)}>
            {suggestion.ids.length} {plural} in {targetName}{" "}
            {linked ? `are related to #${String(part.id)}.` : "have this title."}
          </p>
        )}
        {title !== undefined && (
          <div className={s.title}>
            <span className={s.caption} aria-hidden="true">
              Title of the copy
            </span>
            <TextField
              label="Title of the copy"
              hideLabel
              keepField
              value={title}
              onChange={(event) => onChoose?.({ copy: event.target.value })}
              {...(title.trim() ? {} : { error: "Type a title." })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
