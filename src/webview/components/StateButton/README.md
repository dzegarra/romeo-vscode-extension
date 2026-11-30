# StateButton

The state of a work item: the process colour as a dot, then the name. A button on your own items, a plain label on other people's.

## Props

`state` (`{ name, category, color? }`: the process's own name and colour); `onChangeState?` (the click; later 017's Change state...); `readOnly?` (somebody else's item: a label); `hovered?`, `pressed?` (draw those looks in stories and on the canvas).

## Rules

- Rest: the dot and the name, no border and no background.
- A border only on hover and keyboard focus (the dot's colour mixed into `--hairline-strong`, plus the focus ring on focus); a background only while pressed (the dot's colour at 18 %).
- A label (readOnly, or no `onChangeState`) never gets either, and is not a tab stop.
- A state the process no longer has (`category: "Unknown"` or no colour): hollow dot, muted italic name, dashed border when it shows; the tooltip says why.
- The colour comes from the process as the CSS variable `--sc`; none of it is written in the stylesheet. The click does not reach the card around it.
