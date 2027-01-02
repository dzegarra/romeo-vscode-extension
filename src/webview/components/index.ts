// The design system's components: each one has its page in Boards UI (README + preview), built
// from the README.md next to it. A component here is the only copy: the canvas mounts it from the
// Boards UI bundle (see docs/architecture.md, Design).
export { Avatar, type AvatarProps } from "./Avatar/Avatar.tsx";
export { PersonAvatar, type PersonAvatarProps } from "./Avatar/PersonAvatar.tsx";
export { Badge, type BadgeProps } from "./Badge/Badge.tsx";
export { Banner, type BannerProps } from "./Banner/Banner.tsx";
export {
  SprintOverlapNotice,
  type SprintOverlapNoticeProps,
} from "./SprintOverlapNotice/SprintOverlapNotice.tsx";
export { Breadcrumb, type BreadcrumbProps } from "./Breadcrumb/Breadcrumb.tsx";
export { Button, type ButtonProps } from "./Button/Button.tsx";
export {
  CoverageBadge,
  type CoverageBadgeProps,
  type CoverageLevel,
} from "./CoverageBadge/CoverageBadge.tsx";
export { ClosedRow, type ClosedRowProps } from "./ClosedRow/ClosedRow.tsx";
export {
  DensityToggle,
  type DensityToggleProps,
  type Density,
} from "./DensityToggle/DensityToggle.tsx";
export { Fold, type FoldProps } from "./Fold/Fold.tsx";
export { Chip, type ChipProps } from "./Chip/Chip.tsx";
export { Field, type FieldProps } from "./Field/Field.tsx";
export { Select, type SelectProps, type SelectOption } from "./Select/Select.tsx";
export { TextField, type TextFieldProps } from "./TextField/TextField.tsx";
export { TextareaField, type TextareaFieldProps } from "./TextField/TextField.tsx";
export { DateField, type DateFieldProps } from "./TextField/DateField.tsx";
export {
  Menu,
  MenuCheckItem,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  type MenuCheckItemProps,
  type MenuItemProps,
  type MenuProps,
} from "./Menu/Menu.tsx";
export { Tabs, type TabItem, type TabsProps } from "./Tabs/Tabs.tsx";
export { FilterChip, type FilterChipProps } from "./FilterChip/FilterChip.tsx";
export {
  FilterPanel,
  type FilterPanelProps,
  type FilterGroup,
  type FilterGroupId,
  type FilterValue,
  type OpenGroupChoice,
} from "./FilterPanel/FilterPanel.tsx";
export { Marker, type MarkerProps } from "./Marker/Marker.tsx";
export { Progress, type ProgressProps } from "./Progress/Progress.tsx";
export {
  SidebarTabs,
  type SidebarTabsProps,
  type SidebarTab,
  tabElementId,
  panelElementId,
} from "./SidebarTabs/SidebarTabs.tsx";
export { RefreshButton, type RefreshButtonProps } from "./RefreshButton/RefreshButton.tsx";
export { SearchField, type SearchFieldProps } from "./SearchField/SearchField.tsx";
export {
  SearchMatches,
  type SearchMatchesProps,
  type SearchResult,
} from "./SearchField/SearchMatches.tsx";
export { FilterBar, type FilterBarProps } from "./FilterBar/FilterBar.tsx";
export type { FilterProperty, FilterView } from "./FilterBar/FilterList.tsx";
export { SidebarView, type SidebarViewProps } from "./SidebarView/SidebarView.tsx";
export { SprintGroup, type SprintGroupProps } from "./SprintGroup/SprintGroup.tsx";
export {
  SprintGroupHeader,
  type SprintGroupHeaderProps,
} from "./SprintGroupHeader/SprintGroupHeader.tsx";
export { SprintTree, type SprintTreeProps } from "./SprintTree/SprintTree.tsx";
export { StateMarker, type StateMarkerProps } from "./StateMarker/StateMarker.tsx";
export { TaskRow, type TaskRowProps } from "./TaskRow/TaskRow.tsx";
export { DetailsTaskRow, TaskList, type DetailsTaskRowProps } from "./TaskRow/DetailsTaskRow.tsx";
export { AddTaskRow, type AddTaskRowProps } from "./TaskRow/AddTaskRow.tsx";
export { Spinner, type SpinnerProps } from "./Spinner/Spinner.tsx";
export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  type TableProps,
} from "./Table/Table.tsx";
export { Skeleton, type SkeletonProps } from "./Skeleton/Skeleton.tsx";
export { Hint, type HintProps } from "./Hint/Hint.tsx";
export { WorkCard, type WorkCardProps } from "./WorkCard/WorkCard.tsx";
export { StateButton, type StateButtonProps } from "./StateButton/StateButton.tsx";
export { TeamBadge, type TeamBadgeProps } from "./TeamBadge/TeamBadge.tsx";
export { MetaBadge, type MetaBadgeProps } from "./MetaBadge/MetaBadge.tsx";
export { PersonCard, type PersonCardProps } from "./PersonCard/PersonCard.tsx";
export { PersonHover, type PersonHoverProps } from "./PersonCard/PersonHover.tsx";
export { SnoozedChip } from "./SnoozedChip/SnoozedChip.tsx";
export { ZzBadge, type ZzBadgeProps } from "./ZzBadge/ZzBadge.tsx";
export { MiniTrack, type MiniTrackProps } from "./MiniTrack/MiniTrack.tsx";
export { TrackBars, type TrackBarsProps } from "./TrackBars/TrackBars.tsx";
export { RefBadge, type RefBadgeProps } from "./RefBadge/RefBadge.tsx";
export { PersonSection, type PersonSectionProps } from "./PersonSection/PersonSection.tsx";
export { TimelineSection, type TimelineSectionProps } from "./TimelineSection/TimelineSection.tsx";
export { TimelineRow, type TimelineRowProps } from "./TimelineRow/TimelineRow.tsx";
export { TimelineFooter, type TimelineFooterProps } from "./TimelineFooter/TimelineFooter.tsx";
export { TypeMarker, type TypeMarkerProps } from "./TypeMarker/TypeMarker.tsx";
export { ViewState, type ViewStateProps } from "./ViewState/ViewState.tsx";
export {
  HoverPopover,
  HoverPopover as Popover,
  PopoverCard,
  HOVER_CARD_MIN_WIDTH,
  type HoverPopoverProps,
  type PopoverCardProps,
} from "./Popover/Popover.tsx";
export {
  WorkItemHover,
  WorkItemHoverCard,
  type HoverRow,
  type WorkItemHoverProps,
  type WorkItemHoverCardProps,
} from "./Popover/WorkItemHover.tsx";
export { WorkItemCard, type WorkItemCardProps } from "./WorkItemCard/WorkItemCard.tsx";
export type * from "./types.ts";
export { CleanRow, type CleanRowProps, cleanText } from "./CleanRow/CleanRow.tsx";
export {
  MISSING_TEXT,
  NeedsYouGroup,
  type NeedsYouGroupProps,
  NeedsYouQueue,
  type NeedsYouQueueProps,
} from "./NeedsYouQueue/NeedsYouQueue.tsx";
export {
  BoxDivider,
  HiddenSub,
  LateSub,
  OptionalDivider,
  PrBox,
  type PrBoxProps,
} from "./PrBox/PrBox.tsx";
export {
  PhaseTimeline,
  PhaseTimelineSkeleton,
  type PhaseTimelineProps,
} from "./PhaseTimeline/PhaseTimeline.tsx";
export {
  COMPLETED_PERIODS,
  PeriodSelect,
  REVIEWED_PERIODS,
  type PeriodOption,
  type PeriodSelectProps,
} from "./PeriodSelect/PeriodSelect.tsx";
export {
  PullRequestCard,
  type LinkedEntry,
  type LinkedWorkItem,
  type PullRequestCardProps,
} from "./PullRequestCard/PullRequestCard.tsx";
export {
  DetailsLayout,
  DetailsPageState,
  type DetailsLayoutProps,
  type DetailsPageStateProps,
} from "./DetailsLayout/DetailsLayout.tsx";
export { DetailsHeader, type DetailsHeaderProps } from "./DetailsHeader/DetailsHeader.tsx";
export { StateBar, type StateBarProps } from "./StateBar/StateBar.tsx";
export { RichText, type RichTextProps } from "./RichText/RichText.tsx";
export { FieldList } from "./FieldList/FieldList.tsx";
export { ActionBar, type ActionBarProps, type ActionBarName } from "./ActionBar/ActionBar.tsx";
export {
  BranchList,
  BranchSection,
  type BranchListProps,
  type BranchSectionProps,
  aheadBehindText,
} from "./BranchList/BranchList.tsx";
export {
  BeforeCompletion,
  type BeforeCompletionProps,
} from "./BeforeCompletion/BeforeCompletion.tsx";
export { DependencyList, type DependencyListProps } from "./DependencyList/DependencyList.tsx";
export { ActivityList, type ActivityListProps } from "./ActivityList/ActivityList.tsx";
export type { ActivityFilter } from "./ActivityList/activityRows.ts";
export { PopoverPanel, type PopoverPanelProps } from "./PopoverPanel/PopoverPanel.tsx";
export { Modal, type ModalProps } from "./Modal/Modal.tsx";
export { PickerPopover, type PickerPopoverProps } from "./PickerPopover/PickerPopover.tsx";
export {
  PickerGroup,
  PickerRow,
  PickerSeparator,
  PickerSkeleton,
  type PickerGroupProps,
  type PickerRowProps,
} from "./PickerPopover/PickerParts.tsx";
export { Marked } from "./PickerPopover/Marked.tsx";
export { IterationPicker, type IterationPickerProps } from "./IterationPicker/IterationPicker.tsx";
export { ScopeToggle, type ScopeToggleProps, type ScopeValue } from "./ScopeToggle/ScopeToggle.tsx";
export { PeoplePicker, type PeoplePickerProps } from "./PeoplePicker/PeoplePicker.tsx";
export { TimelineHeader, type TimelineHeaderProps } from "./TimelineHeader/TimelineHeader.tsx";
export { BoardZoom, type BoardZoomProps } from "./BoardZoom/BoardZoom.tsx";
export {
  OptionsPanel,
  TimelineOptions,
  type TimelineOptionsProps,
  type ViewOptionName,
  type ViewOptions,
} from "./TimelineOptions/TimelineOptions.tsx";
export {
  TimelineLegend,
  type LegendState,
  type TimelineLegendProps,
} from "./TimelineLegend/TimelineLegend.tsx";
export { DEFAULT_DAY_WIDTH, dayOffRuns, dayX, daySpan, daysWidth, gridVars } from "./dayGrid.ts";
export {
  TimelineChildRows,
  type TimelineChildRowsProps,
} from "./TimelineChildRows/TimelineChildRows.tsx";
export { SprintChip, sprintChipText, type SprintChipProps } from "./SprintChip/SprintChip.tsx";
export { BoardCorner, type BoardCornerProps } from "./BoardCorner/BoardCorner.tsx";
export { RunTimeBar, type RunTimeBarProps, type RunTimeTone } from "./RunTimeBar/RunTimeBar.tsx";
export {
  RunTimesChart,
  type RunTimesChartProps,
  type RunColumn,
} from "./RunTimesChart/RunTimesChart.tsx";
export { MergeBadges, type MergeBadgesProps } from "./MergeBadges/MergeBadges.tsx";
export { BranchStatus, type BranchStatusProps } from "./BranchStatus/BranchStatus.tsx";
export { BranchAreas, type BranchAreasProps } from "./BranchStatus/BranchAreas.tsx";
export { BranchRunList, type BranchRunListProps } from "./BranchStatus/BranchRunList.tsx";
export { BranchRunRow, type BranchRunRowProps } from "./BranchStatus/BranchRunRow.tsx";
export { BranchRunCard, type BranchRunCardProps } from "./BranchStatus/BranchRunCard.tsx";
export { RunPerson } from "./BranchStatus/RunPerson.tsx";
export { BranchLane, type BranchLaneProps } from "./BranchLane/BranchLane.tsx";
export { PlanBadge, type PlanBadgeProps, PLAN_BADGE_INFO } from "./PlanBadge/PlanBadge.tsx";
export { PlanCard, type PlanCardProps, badgeRoom } from "./PlanCard/PlanCard.tsx";
export type {
  PlanCardCallbacks,
  PlanCardModel,
  PlanItemModel,
  PlanParentModel,
} from "./PlanCard/planCardTypes.ts";
export { PlanCardItem, type PlanCardItemProps } from "./PlanCardItem/PlanCardItem.tsx";
export {
  DragLayer,
  DragGhost,
  DragLabel,
  dropAxis,
  type DragGhostBox,
  type DragLayerProps,
  type DropView,
} from "./DragLayer/DragLayer.tsx";
export { ArrowLayer, type ArrowLayerProps } from "./ArrowLayer/ArrowLayer.tsx";
export { LinkDragLayer, type LinkDragState } from "./LinkDragLayer/LinkDragLayer.tsx";
export {
  LinkCard,
  LinkCardPopover,
  pointAnchor,
  endTooltip,
  type LinkCardProps,
  type LinkEndInfo,
} from "./LinkCard/LinkCard.tsx";
export { LockedHint, type LockedHintProps } from "./LockedHint/LockedHint.tsx";
export {
  AXIS_DATE_H,
  AXIS_ROW_H,
  AXIS_ROW_TALL_H,
  BoardAxis,
  boardAxisHeight,
  laneHeight,
  type AxisRange,
  type AxisTone,
  type BoardAxisProps,
} from "./BoardAxis/BoardAxis.tsx";
export * as Board from "./Board/Board.ts";
export {
  FoldChevron,
  GroupHeader,
  RowLabel,
  SectionHeader,
  type GroupHeaderProps,
  type RowLabelProps,
  type SectionHeaderProps,
} from "./Board/Board.ts";
export { cellText, type CellText } from "./BoardAxis/cellText.ts";
export {
  NowLine as BoardNowLine,
  type NowLineProps as BoardNowLineProps,
} from "./BoardAxis/NowLine.tsx";
export {
  BoardGrid,
  type BoardGridProps,
  type GridBand,
  type GridDaysOff,
  type GridRowBand,
} from "./BoardGrid/BoardGrid.tsx";
export {
  PlannerBoard,
  axisHeight,
  boardWidth,
  type AxisDrop,
  type BoardLane,
  type PlannerBoardAxisProps,
  type PlannerBoardProps,
} from "./PlannerBoard/PlannerBoard.tsx";
export {
  TeamsBoard,
  laneLabelHeight,
  type TeamLaneModel,
  type TeamsBoardLabels,
  type TeamsBoardProps,
} from "./TeamsBoard/TeamsBoard.tsx";
export {
  PlannerSkeleton,
  SKELETON_LANES,
  type PlannerSkeletonProps,
} from "./PlannerSkeleton/PlannerSkeleton.tsx";
export {
  ReleaseStrip,
  type ReleaseStripProps,
  type StripMark,
} from "./ReleaseStrip/ReleaseStrip.tsx";
export {
  PlannerHeader,
  type HeaderLock,
  type HeaderSuggestions,
  type PlannerHeaderProps,
  type ReleaseChoice,
} from "./PlannerHeader/PlannerHeader.tsx";
export {
  PlannerLegend,
  type LegendHue,
  type PlannerLegendProps,
} from "./PlannerLegend/PlannerLegend.tsx";
export {
  PlannerOptions,
  type PlannerOptionValues,
  type PlannerOptionsProps,
} from "./PlannerOptions/PlannerOptions.tsx";
export {
  HoverCardHost,
  type HoverCardHostProps,
  type HoverTarget,
} from "./HoverCardHost/HoverCardHost.tsx";
export { MoveDialog, type MoveDialogLine, type MoveDialogProps } from "./MoveDialog/MoveDialog.tsx";
export { SyncDates, type SyncDatesProps } from "./SyncDates/SyncDates.tsx";
export { SyncList } from "./SyncDates/SyncList.tsx";
export { SyncDialog, type SyncDialogProps } from "./SyncDialog/SyncDialog.tsx";
export { CapacityFooter, type CapacityFooterProps } from "./CapacityFooter/CapacityFooter.tsx";
export { EditingLine, type EditingLineProps } from "./EditingLine/EditingLine.tsx";
export {
  ChangeLogPanel,
  type ChangeLogPanelProps,
  type WritingGroup,
} from "./ChangeLogPanel/ChangeLogPanel.tsx";
export {
  CapacitySettings,
  type CapacitySettingsProps,
  type EstimateFieldOption,
} from "./CapacitySettings/CapacitySettings.tsx";
export {
  CapacityHeader,
  type CapacityGrouping,
  type CapacityHeaderProps,
} from "./CapacityHeader/CapacityHeader.tsx";
export {
  PeopleBoard,
  type PeopleBoardLabels,
  type PeopleBoardNote,
  type PeopleBoardProps,
  type PeopleCellModel,
  type PeopleColumn,
  type PeopleGroupModel,
  type PeopleLaneModel,
} from "./PeopleBoard/PeopleBoard.tsx";
export { LoadMeter, type LoadMeterModel, type LoadMeterProps } from "./LoadMeter/LoadMeter.tsx";
export {
  CapacityBreakdownCard,
  type CapacityBreakdownCardProps,
} from "./CapacityBreakdownCard/CapacityBreakdownCard.tsx";
export {
  EstimateCard,
  parseEstimate,
  type EstimateCardProps,
} from "./EstimateCard/EstimateCard.tsx";
export { ActivityBar, activityMeterOf, type ActivityBarModel } from "./ActivityBar/ActivityBar.tsx";
export { EditLockButton, type EditLockButtonProps } from "./EditLockButton/EditLockButton.tsx";
export { Toast, type ToastMessage, type ToastProps } from "./Toast/Toast.tsx";
export { DaysOffCalendar, type DaysOffCalendarProps } from "./DaysOffCalendar/DaysOffCalendar.tsx";
export { SharedCapacity, type SharedCapacityProps } from "./SharedCapacity/SharedCapacity.tsx";
export { CalendarDaysOff, type CalendarDaysOffProps } from "./CalendarDaysOff/CalendarDaysOff.tsx";
export { CalendarMarks } from "./CalendarDaysOff/CalendarMarks.tsx";
export type { CalendarDaysOffData, CalendarSprint } from "./CalendarDaysOff/types.ts";
export { SharedCapacityLegend } from "./SharedCapacity/SharedCapacityLegend.tsx";
export type { SharedModel, PersonRow } from "./SharedCapacity/model.ts";
export { StructureMark, type StructureMarkProps } from "./StructureMark/StructureMark.tsx";
export { StructureMatrix, type StructureMatrixProps } from "./StructureMatrix/StructureMatrix.tsx";
export {
  TeamLinksMenu,
  type TeamLinksMenuItem,
  type TeamLinksMenuProps,
} from "./StructureMatrix/TeamLinksMenu.tsx";
export { SprintDialog, type SprintDialogProps } from "./SprintDialog/SprintDialog.tsx";
export { TargetPicker, type TargetPickerProps } from "./TargetPicker/TargetPicker.tsx";
export { PartRow, type PartRowProps } from "./PartRow/PartRow.tsx";
export {
  ReleaseMoveDialog,
  type ReleaseMoveDialogProps,
} from "./ReleaseMoveDialog/ReleaseMoveDialog.tsx";
export { SplitDialog, type SplitDialogProps } from "./SplitDialog/SplitDialog.tsx";
export {
  CreateSprintButton,
  type CreateSprintButtonProps,
} from "./CreateSprintButton/CreateSprintButton.tsx";
export {
  SuggestionCard,
  type SuggestionCardProps,
  type SuggestionLoad,
} from "./SuggestionCard/SuggestionCard.tsx";
export {
  SuggestionPins,
  type Pin,
  type SuggestionPinsProps,
} from "./SuggestionPins/SuggestionPins.tsx";
export { PreviewLayer, moveRoute, type PreviewOverlay } from "./PreviewLayer/PreviewLayer.tsx";
export {
  SuggestionsPanel,
  type AppliedSuggestion,
  type SelectedSuggestion,
  type SuggestionsPanelProps,
} from "./SuggestionsPanel/SuggestionsPanel.tsx";
