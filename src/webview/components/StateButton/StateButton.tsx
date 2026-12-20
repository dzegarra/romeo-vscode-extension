import type { CSSProperties } from "react";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { type StateInfo, isUnknown } from "../types.ts";
import s from "./StateButton.module.css";

export interface StateButtonProps {
  /** The state to show: its name and the process colour (a state no longer in the process has none). */
  state: StateInfo;
  /** Changing the state is the user's move on their own item. Without it, or with `readOnly`, a plain label. */
  onChangeState?: () => void;
  /** Somebody else's item: a label, same look, never a border or a background. */
  readOnly?: boolean;
  /** Draws the hover look (stories, canvas). */
  hovered?: boolean;
  /** Draws the pressed look (stories, canvas). */
  pressed?: boolean;
}

/**
 * The state of a work item: the process colour as a dot, then the name. A button on the user's own
 * items (it opens 017's Change state...), a label on other people's.
 */
export function StateButton({
  state,
  onChangeState,
  readOnly = false,
  hovered = false,
  pressed = false,
}: StateButtonProps) {
  const unknown = isUnknown(state);
  const label = !onChangeState || readOnly;
  const style = (state.color ? { ["--sc" as string]: state.color } : undefined) as
    | CSSProperties
    | undefined;
  const className = cx(
    s.root,
    unknown && s.unknown,
    label ? s.label : s.button,
    !label && hovered && s.hov,
    !label && pressed && s.press,
  );
  const title = unknown ? "This state is no longer in the process" : undefined;
  if (label)
    return (
      <span className={className} style={style} title={title}>
        {state.name}
      </span>
    );
  return (
    <span
      className={cx(s.wrap, hovered && s.hov, pressed && s.press, unknown && s.unknown)}
      style={style}
    >
      <Button
        variant="raw"
        title={title ?? "Change state"}
        onClick={(event) => {
          event.stopPropagation();
          onChangeState();
        }}
      >
        {state.name}
      </Button>
    </span>
  );
}
