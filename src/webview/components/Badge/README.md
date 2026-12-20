# Badge

A label or a number. Built on the baby-ui `badge` (`components/ui/badge`); the tones paint it on our tokens.

## Props

`tone`: `neutral` | `accent` | `outline` | `info` | `success` | `warning` | `danger` | `count` | `color` (the colour comes from `color`, a `#rrggbb` or a token); `size`: `md` (20 px) | `sm` (16 px); `ghost` (text only); `dashed`; `solid` (a `count` that is on); `icon?`; any `span` attribute (`title`, `aria-*`, `data-*`).

## Rules

Radius-xs for labels, radius-full for counts. Type steps `badge` (10.5/14) and `badge-sm` (10/12). Never interactive: no hover, disabled or loading state. A thing you can click is a `Chip` or a `Button`.
