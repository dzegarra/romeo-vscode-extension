import { Toast as Primitive } from "@base-ui/react/toast";
import { useEffect, useRef } from "react";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import s from "./Toast.module.css";

export const TOAST_TIMEOUT_MS = 8000;
/** One id for every message, so a new one takes the place of the one shown. */
const TOAST_ID = "toast";

export interface ToastMessage {
  /** A new id shows the message again, with the full time, even if the text is the same. */
  id: string | number;
  message: string;
}

export interface ToastProps {
  /** What to say; `null` takes the message away (e.g. the plan locked). */
  toast: ToastMessage | null;
  /** Adds the "Undo" button. The message goes after it. */
  onUndo?: () => void;
  /** It went by itself (time, Escape, swipe, Undo): set `toast` to `null`. */
  onDismiss?: () => void;
  /** Distance from the bottom of the view, so it sits above the panel footer. */
  offset?: number | string;
  /** Milliseconds it stays; `0` keeps it (stories). */
  timeout?: number;
}

/**
 * The message after a write made without a dialog (059 FR-013), on Base UI's toast: its timer,
 * the pause on hover and focus and the polite live region. One at a time.
 */
export function Toast({ timeout = TOAST_TIMEOUT_MS, ...props }: ToastProps) {
  return (
    <Primitive.Provider timeout={timeout} limit={1}>
      <Messages {...props} />
    </Primitive.Provider>
  );
}

function Messages({
  toast,
  onUndo,
  onDismiss,
  offset = "var(--space-3)",
}: Omit<ToastProps, "timeout">) {
  const { toasts, add, close } = Primitive.useToastManager();
  const latest = useRef({ toast, onDismiss });
  latest.current = { toast, onDismiss };
  const id = toast?.id;
  const message = toast?.message;
  useEffect(() => {
    if (message === undefined) {
      close(TOAST_ID);
      return;
    }
    add({
      id: TOAST_ID,
      title: message,
      // Not told when the caller took it away itself.
      onClose: () => {
        if (latest.current.toast) latest.current.onDismiss?.();
      },
    });
  }, [id, message, add, close]);
  return (
    <Primitive.Viewport className={s.viewport} style={{ bottom: offset }}>
      {toasts.map((item) => (
        <Primitive.Root key={item.id} toast={item} className={s.toast}>
          <Glyph name="check" size={16} />
          <Primitive.Title render={<p />} className={s.message} />
          {onUndo && (
            <Button
              compact
              onClick={() => {
                onUndo();
                close(item.id);
              }}
            >
              Undo
            </Button>
          )}
        </Primitive.Root>
      ))}
    </Primitive.Viewport>
  );
}
