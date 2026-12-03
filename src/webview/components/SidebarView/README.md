# SidebarView

The page of a sidebar webview: background, type and padding.

## Props

`children`: a Banner (optional), then the SprintTree or a ViewState.

## Rules

8 px padding, 8 px between the banner and the list; works from 260 to 340 px with no horizontal scroll (004/FR-015).

The native scrollbar is hidden; a thin overlay thumb (VS Code's scrollbarSlider colours) shows at the right edge only while the content overflows, and the content width is the same with or without it (022 FR-016).
