# Hint

The tooltip of the webview, baby-ui `tooltip` (`components/ui/tooltip`, installed untouched), 057 T033. Full text of something shortened, or the name of an icon.

## Props

`text` (the content), `children` (the one focusable element it opens on), `open?` (draws it open: stories, canvas), `disabled?` (stays closed, the child as it is), `delay?` (ms, default 250), `align?` (`start` by default, `center` under a segment).

## Behaviour

Opens below, start-aligned, 6 px off the trigger, after 250 ms of hover and at once on keyboard focus; not hoverable; at most `--overlay` wide; `raised` fill, no edge. The trigger is the child itself (no wrapper); while open it gets `aria-describedby` and the bubble has `role="tooltip"`. Portalled to the body, which carries the theme class. Never holds the only copy of something needed to act.
