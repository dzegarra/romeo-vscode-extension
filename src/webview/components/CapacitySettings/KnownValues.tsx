import { useState } from "react";
import { Button } from "../Button/Button.tsx";
import { MenuListItem } from "../Menu/MenuListItem.tsx";
import { TextField } from "../TextField/TextField.tsx";
import s from "./KnownValues.module.css";

/** What the host answered to `ruleValues`: loading, the values, or why the read failed. */
export type RuleValuesState =
  | { status: "loading" }
  | { status: "ready"; values: readonly string[] }
  | { status: "error"; error: string };

export interface KnownValuesProps {
  /** None: not asked yet, drawn as loading. */
  state?: RuleValuesState;
  /** Another rule already has this value: a hint, it can still be picked. */
  used?: (value: string) => boolean;
  onPick: (value: string) => void;
  onRetry?: () => void;
}

/** The known values of a rule's source, as the Pick popover shows them: a filter over one list. */
export function KnownValues({ state, used, onPick, onRetry }: KnownValuesProps) {
  const [filter, setFilter] = useState("");
  if (state?.status === "error") {
    return (
      <div className={s.root}>
        <div className={s.err} role="alert">
          <b>Couldn't read the values.</b>
          <span>{state.error}</span>
          <Button variant="secondary" compact onClick={onRetry}>
            Retry
          </Button>
        </div>
        <span className={s.sub}>You can still type a value.</span>
      </div>
    );
  }
  return (
    <div className={s.root}>
      <TextField
        compact
        hideLabel
        label="Filter values"
        placeholder="Filter"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {state?.status === "ready" ? (
        <div className={s.items}>
          {state.values
            .filter((v) => v.toLowerCase().includes(filter.toLowerCase()))
            .map((v) => (
              <MenuListItem
                key={v}
                mono
                hint={used?.(v) ? "used" : undefined}
                onSelect={() => onPick(v)}
              >
                {v}
              </MenuListItem>
            ))}
          {state.values.length === 0 && <div className={s.sub}>Nothing to pick: type a value.</div>}
        </div>
      ) : (
        <div role="status" aria-label="Reading values">
          <div className={s.sub}>Reading the known values…</div>
          <div className={s.skeleton} />
          <div className={s.skeleton} />
        </div>
      )}
    </div>
  );
}
