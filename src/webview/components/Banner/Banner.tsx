import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./Banner.module.css";

export interface BannerProps {
  kind: "throttled" | "stale" | "alerts";
  title: string;
  text: string;
  actionLabel?: string;
  /** Throttled: how much of the wait is left, 0 to 1 (the line at the bottom). */
  remaining?: number;
  /** Alerts: nothing left to fix (Show all is still offered): muted, no tint. */
  resolved?: boolean;
  onAction?: () => void;
}

const ICONS = { throttled: "timer", stale: "cloud-off", alerts: "alert-triangle" } as const;

/** A message above the list about the data; the list stays usable below (006). */
export function Banner({
  kind,
  title,
  text,
  actionLabel,
  remaining = 0.62,
  resolved = false,
  onAction,
}: BannerProps) {
  return (
    <div className={cx(s.root, s[kind], resolved && s.resolved)} role="status">
      <span className={s.icon}>
        <Glyph name={ICONS[kind]} size={14} />
      </span>
      <div className={s.body}>
        <span className={s.title}>{title}</span>
        {text ? <span className={s.text}>{text}</span> : null}
      </div>
      {actionLabel ? (
        <Button variant="ghost" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
      {kind === "throttled" ? (
        <span
          className={s.timer}
          style={{ width: `${Math.round(remaining * 100)}%` }}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
