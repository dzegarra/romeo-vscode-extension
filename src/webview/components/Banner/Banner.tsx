import { cn } from "../../lib/cn.ts";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Alert, AlertTitle } from "../ui/alert/alert.tsx";

export interface BannerProps {
  kind: "throttled" | "stale" | "alerts";
  title: string;
  text: string;
  actionLabel?: string;
  /** Throttled: how much of the wait is left, 0 to 1 (the line at the bottom). */
  remaining?: number;
  /** Alerts: nothing left to fix (Show all is still offered): muted, no tint. */
  resolved?: boolean;
  /** Alerts (054): the items with snoozed alerts, "· M snoozed" after the text; absent or 0: nothing. */
  snoozed?: number;
  onAction?: () => void;
}

const ICONS = { throttled: "timer", stale: "cloud-off", alerts: "alert-triangle" } as const;

/** Variant and extra look per kind (baby-ui `alert`): warning, info on the info-soft fill, destructive. */
const LOOK = {
  throttled: { variant: "warning", fill: "[&>svg]:text-warning" },
  stale: { variant: "info", fill: "bg-info-soft [&>svg]:text-link" },
  alerts: { variant: "destructive", fill: "items-center [&>svg]:text-destructive" },
} as const;

/** A message above the list about the data; the list stays usable below (006). */
export function Banner({
  kind,
  title,
  text,
  actionLabel,
  remaining = 0.62,
  resolved = false,
  snoozed = 0,
  onAction,
}: BannerProps) {
  const look = LOOK[kind];
  return (
    <Alert
      role="status"
      variant={resolved ? "info" : look.variant}
      className={cn(
        "flex gap-2 overflow-hidden px-3 py-2 text-xs has-[>svg]:gap-x-2",
        resolved ? "items-center bg-raised [&>svg]:text-muted-foreground" : look.fill,
      )}
    >
      <Glyph name={ICONS[kind]} size={16} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-muted-foreground">
        <AlertTitle className="min-h-0">{title}</AlertTitle>
        {text || snoozed > 0 ? (
          <span>
            {text}
            {text && snoozed > 0 ? " " : null}
            {snoozed > 0 ? (
              <span
                className="inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums"
                title={`${snoozed} work ${snoozed === 1 ? "item has" : "items have"} snoozed team rule alerts. Romeo: Show snoozed alerts lists them.`}
              >
                {text ? "· " : null}
                <Glyph name="bell-off" size={11} />
                {snoozed} snoozed
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      {actionLabel ? (
        <span className="-mr-1 shrink-0 self-center">
          <Button variant="secondary" compact onClick={onAction}>
            {actionLabel}
          </Button>
        </span>
      ) : null}
      {kind === "throttled" ? (
        <span
          className="absolute bottom-0 left-0 h-0.5 bg-warning opacity-70"
          style={{ width: `${Math.round(remaining * 100)}%` }}
          aria-hidden="true"
        />
      ) : null}
    </Alert>
  );
}
