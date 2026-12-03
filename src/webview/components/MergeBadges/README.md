# MergeBadges

The pull requests merged into a branch that a run built, as RefBadges.

## Props

`merges` (`{ id, mine }`, from `mergeRefs`), `more?` (merges not shown, "+n"), `repositoryId?` (makes each badge a right-click target of its pull request).

## Rules

- A merged pull request badge each; the user's own is amber.
- "+n" after the badges when other merges are left out.
- Nothing when no merge is known.
