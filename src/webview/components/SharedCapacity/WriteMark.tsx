import { Button } from "../Button/Button.tsx";
import { HoverPopover } from "../Popover/Popover.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { cx } from "../cx.ts";
import s from "./SharedCapacity.module.css";
import { type WriteState } from "./shared.ts";

/**
 * The mark of a write that is not done (051/FR-012), 14 px: writing is a quiet turning ring; not saved is red, its
 * hover or focus card tells why and offers Retry; changed in Azure DevOps meanwhile is amber with a tooltip.
 */
export function WriteMark({
  write,
  onRetry,
  locked,
  side = "right",
}: {
  write: WriteState;
  onRetry?: (() => void) | undefined;
  locked?: boolean | undefined;
  side?: "left" | "right";
}) {
  const wrap = cx(s.mkWrap, side === "left" && s.mkAt);
  const swallow = {
    "data-mark": "",
    onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  };
  // Writing: the bar's animated border says it; no mark.
  if (write.state === "writing") return null;
  if (write.state === "conflict") {
    const text = write.message ?? "Changed in Azure DevOps meanwhile";
    return (
      <b className={wrap} {...swallow}>
        <Hint text={text}>
          <Button variant="raw" ariaLabel={text}>
            <span className={cx(s.mk, s.mkConflict)}>!</span>
          </Button>
        </Hint>
      </b>
    );
  }
  return (
    <HoverPopover
      label="Not saved"
      delay={0}
      minWidth={0}
      align={side === "left" ? "start" : "end"}
      openOnFocus
      content={
        <>
          <span className={s.popTitle}>Not saved</span>
          <span className={s.mkErrText} role="alert">
            {write.message ?? "The edit was not written."}
          </span>
          <span className={s.sub}>
            {locked ? "Click Edit plan, then Retry." : "It is kept here. Refresh drops it."}
          </span>
          <span className={s.actions}>
            <Button
              variant="secondary"
              compact
              icon="refresh"
              disabled={locked === true}
              onClick={onRetry}
            >
              Retry
            </Button>
          </span>
        </>
      }
    >
      <b className={wrap} {...swallow}>
        <Button variant="raw" ariaLabel="Not saved">
          <span className={cx(s.mk, s.mkErr)}>!</span>
        </Button>
      </b>
    </HoverPopover>
  );
}
