import { Fragment, type ReactNode } from "react";

/** `text` with the typed words marked: text nodes and `<mark>`, never markup from the data. */
export function Marked({ text, words }: { text: string; words: readonly string[] }): ReactNode {
  if (words.length === 0) return text;
  const lower = text.toLowerCase();
  const on = Array.from({ length: text.length }, () => false);
  for (const w of words) {
    for (let at = lower.indexOf(w); at >= 0; at = lower.indexOf(w, at + w.length))
      on.fill(true, at, at + w.length);
  }
  const out: ReactNode[] = [];
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && on[j] === on[i]) j++;
    const part = text.slice(i, j);
    out.push(on[i] ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>);
    i = j;
  }
  return out;
}
