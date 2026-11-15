// Where each component's preview sits on its Boards UI page: group and card height (px).
// The previews are the stories of each component (previews.tsx); a test checks every component
// is listed here.

export const PREVIEW_META: Record<string, { group: string; height: number; width?: number }> = {
  Button: { group: "Primitives", height: 230 },
  Badge: { group: "Primitives", height: 70 },
  Avatar: { group: "Primitives", height: 70 },
  Tooltip: { group: "Primitives", height: 70 },
  Progress: { group: "Primitives", height: 60 },
  SearchBox: { group: "Controls", height: 200 },
  FilterChip: { group: "Controls", height: 70 },
  FilterPanel: { group: "Controls", height: 900 },
  DensityToggle: { group: "Controls", height: 70 },
  SidebarView: { group: "Layout", height: 220 },
  SidebarTabs: { group: "Layout", height: 330 },
  SprintStrip: { group: "Rows", height: 520 },
  SprintTree: { group: "Layout", height: 180 },
  SprintGroup: { group: "Rows", height: 300 },
  SprintGroupHeader: { group: "Rows", height: 220 },
  StatusSection: { group: "Rows", height: 170 },
  WorkItemCard: { group: "Cards", height: 900 },
  TaskRow: { group: "Rows", height: 130 },
  ClosedRow: { group: "Rows", height: 220 },
  TypeMarker: { group: "Markers", height: 70 },
  StateMarker: { group: "Markers", height: 170 },
  Marker: { group: "Markers", height: 160 },
  WaitingTooltip: { group: "Markers", height: 100 },
  Breadcrumb: { group: "Rows", height: 80 },
  Banner: { group: "Feedback", height: 150 },
  ViewState: { group: "Feedback", height: 340, width: 640 },
};
