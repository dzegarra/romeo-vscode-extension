// The order of the extension's status bar items, left to right (OLD statusBarOrder): the alarm of a
// broken watched branch first, then the place (main folder / worktree), the current work item, CI,
// reviews, my PRs that need me, the work items to fix (025). A higher priority is further left. 026's worktree item (91) and
// 011's work item (90) keep the numbers they have. Pure.
export const STATUS_BAR_PRIORITY = {
  branchBreak: 100,
  place: 91,
  workItem: 90,
  ci: 89,
  reviews: 88,
  myPullRequests: 87,
  rulesToFix: 86,
} as const;
