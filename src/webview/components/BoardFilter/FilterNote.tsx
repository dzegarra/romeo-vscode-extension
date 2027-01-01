import type { ReactNode } from "react";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import s from "./BoardFilter.module.css";

/** A line in the place of a list: being read, not read (with Retry) or nothing to list. */
export function FilterNote({
  kind,
  children,
  onRetry,
}: {
  kind?: "reading" | "failed";
  children: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className={s.note} role={kind === "failed" ? "alert" : "status"}>
      {kind === "reading" && <Spinner />}
      {kind === "failed" && <Glyph name="alert-triangle" size={14} className={s.danger} />}
      <span>{children}</span>
      {onRetry && (
        <Button variant="secondary" compact onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
