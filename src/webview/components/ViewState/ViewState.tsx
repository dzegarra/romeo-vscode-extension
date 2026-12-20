import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./ViewState.module.css";

export type ViewStateKind =
  | "loading"
  | "noProject"
  | "signIn"
  | "patRefused"
  | "identityNotAccepted"
  | "projectNotFound"
  | "offline"
  | "error"
  | "noTeam"
  | "noSprint";

const ART: Record<Exclude<ViewStateKind, "loading">, { icon: GlyphName; error: boolean }> = {
  noProject: { icon: "folder", error: false },
  signIn: { icon: "log-in", error: false },
  patRefused: { icon: "key", error: true },
  identityNotAccepted: { icon: "shield", error: true },
  projectNotFound: { icon: "search", error: true },
  offline: { icon: "cloud-off", error: true },
  error: { icon: "alert", error: true },
  noTeam: { icon: "users", error: false },
  noSprint: { icon: "calendar", error: false },
};

export interface ViewStateAction {
  label: string;
  variant: "primary" | "secondary" | "ghost";
  command?: string;
}

export interface ViewStateProps {
  kind: ViewStateKind;
  title?: string;
  text?: string;
  actions?: ViewStateAction[];
  hint?: string;
  /** The first button takes focus when the state follows a user action. */
  focusFirst?: boolean;
  /** The accessible name of the loading skeleton. */
  loadingLabel?: string;
  onAction?: (action: ViewStateAction) => void;
}

/** The whole view when there is nothing to list: loading and every connection state of 001. */
export function ViewState({
  kind,
  title,
  text,
  actions = [],
  hint,
  focusFirst,
  loadingLabel = "Loading your sprint work",
  onAction,
}: ViewStateProps) {
  if (kind === "loading")
    return (
      <div className={s.skel} role="status" aria-busy="true" aria-label={loadingLabel}>
        <div className={s.skelHead}>
          <div className={s.line} style={{ width: "45%", height: "var(--space-3)" }} />
          <div className={s.line} style={{ width: "100%", height: "var(--space-1)" }} />
        </div>
        {[
          [82, 40],
          [68, 52],
          [90, 35],
        ].map(([a, b]) => (
          <div key={a} className={s.skelCard}>
            <div className={s.line} style={{ width: `${a}%` }} />
            <div className={s.line} style={{ width: `${b}%`, height: "var(--space-1\\.5)" }} />
          </div>
        ))}
      </div>
    );
  const art = ART[kind];
  const id = `vs-${kind}`;
  return (
    <section
      className={cx(s.root, art.error && s.error)}
      role={art.error ? "alert" : undefined}
      aria-labelledby={id}
    >
      <div className={s.art}>
        <Glyph name={art.icon} size={22} />
      </div>
      <h2 id={id} className={s.title}>
        {title}
      </h2>
      {text ? <p className={s.text}>{text}</p> : null}
      <div className={s.actions}>
        {actions.map((a, i) => (
          <Button
            key={a.label}
            variant={a.variant}
            block
            focused={focusFirst === true && i === 0}
            onClick={() => onAction?.(a)}
          >
            {a.label}
          </Button>
        ))}
      </div>
      {hint ? <p className={s.hint}>{hint}</p> : null}
    </section>
  );
}
