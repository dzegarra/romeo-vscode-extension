import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./Banner.module.css";

export interface BannerProps {
  kind: "throttled" | "stale";
  title: string;
  text: string;
  actionLabel?: string;
  /** Throttled: how much of the wait is left, 0 to 1 (the line at the bottom). */
  remaining?: number;
  onAction?: () => void;
}

/** A message above the list about the data; the list stays usable below (006). */
export function Banner({
  kind,
  title,
  text,
  actionLabel,
  remaining = 0.62,
  onAction,
}: BannerProps) {
  return (
    <div className={cx(s.root, s[kind])} role="status">
      <span className={s.icon}>
        <Glyph name={kind === "throttled" ? "timer" : "cloud-off"} size={14} />
      </span>
      <div className={s.body}>
        <span className={s.title}>{title}</span>
        <span className={s.text}>{text}</span>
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
