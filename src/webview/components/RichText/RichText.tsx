import { Button } from "../Button/Button.tsx";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { RichTextModel } from "../../detailsProtocol.ts";
import { cx } from "../cx.ts";
import s from "./RichText.module.css";

export interface RichTextProps extends RichTextModel {
  /** A click on a link of the text (the click itself is cancelled). */
  onOpenLink?: (url: string) => void;
  /** Starts unfolded (a page restoring what the reader had open). */
  initiallyExpanded?: boolean;
  /** The reader unfolded or folded the text. */
  onExpandedChange?: (expanded: boolean) => void;
}

/** Whole pixels of a `width` / `height` attribute, or undefined. */
function px(value: string | null): number | undefined {
  if (value === null || !/^\d{1,4}$/.test(value)) return undefined;
  return Number(value);
}

/**
 * An `img` whose source is not a data URI is an organization image still downloading: it is
 * replaced by a box of its size. Sizes go through the CSSOM (the CSP blocks inline style attributes).
 */
function placeholders(root: HTMLElement): void {
  for (const img of Array.from(root.querySelectorAll("img"))) {
    if ((img.getAttribute("src") ?? "").startsWith("data:")) continue;
    const box = root.ownerDocument.createElement("span");
    box.className = s.placeholder ?? "";
    box.setAttribute("role", "img");
    box.setAttribute("aria-busy", "true");
    box.setAttribute("aria-label", "Image downloading");
    const w = px(img.getAttribute("width"));
    const h = px(img.getAttribute("height"));
    if (w !== undefined) box.style.width = `${w}px`;
    if (h !== undefined) box.style.height = `${h}px`;
    const bar = root.ownerDocument.createElement("span");
    bar.className = s.skeleton ?? "";
    box.append(bar);
    img.replaceWith(box);
  }
}

export function RichText({
  label,
  html,
  onOpenLink,
  initiallyExpanded = false,
  onExpandedChange,
}: RichTextProps) {
  const body = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [overflows, setOverflows] = useState(false);

  const measure = useCallback(() => {
    const el = body.current;
    if (el && !expanded) setOverflows(el.scrollHeight > el.clientHeight);
  }, [expanded]);

  // The host sanitized the html (research R6: allow-list, no style, no script). It is parsed into
  // an inert document and its nodes are moved in (the CSP tests forbid innerHTML writes), with the
  // placeholders already in.
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const doc = new DOMParser().parseFromString(html, "text/html");
    placeholders(doc.body);
    el.replaceChildren(...Array.from(doc.body.childNodes));
    measure();
  }, [html, measure]);

  if (html.trim() === "") return null;

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = (e.target as Element).closest("a[href]");
    if (!a || !e.currentTarget.contains(a)) return;
    e.preventDefault();
    onOpenLink?.(a.getAttribute("href") ?? "");
  };

  const folded = !expanded && overflows;
  return (
    <section className={s.root}>
      {label !== "" && <h2 className={s.label}>{label}</h2>}
      <div
        ref={body}
        className={cx(s.body, !expanded && s.fold, folded && s.faded)}
        onClick={onClick}
        onLoadCapture={measure}
      />
      {overflows && (
        <Button
          variant="link"
          compact
          folds={expanded ? "open" : "closed"}
          onClick={() => {
            setExpanded(!expanded);
            onExpandedChange?.(!expanded);
          }}
        >
          {expanded ? "Show less" : "Show all"}
        </Button>
      )}
    </section>
  );
}
