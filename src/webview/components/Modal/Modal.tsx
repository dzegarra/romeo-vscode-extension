import { useEffect, useRef, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog/dialog.tsx";
import s from "./Modal.module.css";

export interface ModalProps {
  /** The name of the dialog. */
  title: ReactNode;
  /** Said under the title; it describes the dialog. */
  description?: ReactNode;
  /** Between the header and the footer: the only part that scrolls. */
  children?: ReactNode;
  /** Under the body, always visible (the buttons). */
  footer?: ReactNode;
  /** Asked to close: Escape, and a press on the backdrop (unless `dismissOnBackdrop` is off). One call each. */
  onClose?: () => void;
  /** A press on the backdrop closes it (default). */
  dismissOnBackdrop?: boolean;
  /** The element that has the focus on open, found inside the dialog (default: the first one). */
  initialFocus?: string;
  className?: string;
}

/**
 * The modal dialog every dialog of the webview shares: baby-ui's Dialog with a fixed header, one scrolling body and a
 * fixed footer. The parent mounts and unmounts it; it is open while it exists.
 */
export function Modal({
  title,
  description,
  children,
  footer,
  onClose,
  dismissOnBackdrop = true,
  initialFocus,
  className,
}: ModalProps) {
  const body = useRef<HTMLDivElement>(null);
  // The kit's DialogContent takes no `initialFocus`, and its own focus manager runs after mount: ours runs after it.
  useEffect(() => {
    if (!initialFocus) return undefined;
    const focus = () =>
      body.current
        ?.closest("[data-slot=dialog-content]")
        ?.querySelector<HTMLElement>(initialFocus)
        ?.focus();
    focus();
    const frameId = requestAnimationFrame(focus);
    const timer = window.setTimeout(focus, 50);
    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timer);
    };
  }, [initialFocus]);
  return (
    <Dialog
      open
      dismissOnBackdrop={dismissOnBackdrop}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
    >
      <DialogContent className={`${s.modal} ${className ?? ""}`}>
        <DialogHeader className={s.header}>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div ref={body} className={s.body}>
          {children}
        </div>
        {footer && <DialogFooter className={s.footer}>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
