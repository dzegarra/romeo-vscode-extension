# RichText

A rich-text field of a work item (description, acceptance criteria and the like) drawn from the sanitized HTML the host sends.

## Props

`label`, `html` (a `RichTextModel` of `detailsProtocol.ts`), `onOpenLink(url)`, `initiallyExpanded?` and `onExpandedChange(expanded)` (so a page can keep what the reader unfolded).

## Rules

The html is already sanitized by the host (allow-list, no style, no script) and is parsed into an inert document and its nodes moved in (no `innerHTML`, which the CSP test forbids; the CSP blocks scripts anyway). Elements (p, lists, headings, code, pre, blockquote, tables, links, images) are styled with tokens only, at most 72ch wide. Empty html draws nothing (no label either).

## Behaviour

- Text longer than 12 lines is folded with a fade; "Show all" opens it and "Show less" folds it again.
- An `img` whose source is not a `data:` URI is an organization image still downloading: it is drawn as a box of its size (220 x 120 when it has none) until the data URI arrives. Images of other hosts arrive as links.
- A click on a link is cancelled and sent to `onOpenLink(url)`.
