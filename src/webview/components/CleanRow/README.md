# CleanRow

The last row of the Now queue (010 story 2.5): the branches that can be deleted (007 story 4: their pull request completed, no active pull request, not the default branch), counted in one row rather than listed.

## Props

`count`, `focused?`, `onOpen` (opens 007's clean-up command).

## Layout

A dashed row: the branch-minus glyph, "1 branch can go" or "N branches can go", and "Clean up ›" in the accent at the right. Not drawn when no branch can go.

## Behaviour

`treeitem` level 1 named "Clean up, 2 branches can go". A click, Enter or Space opens the clean-up. It is not counted in the Now tab's count (story 2.4).
