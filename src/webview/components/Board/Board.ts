// The Board family (058 role 3): its parts, as one namespace (`Board.SectionHeader`…) for the design system's
// one-folder-one-component rule. Boards import the parts by name.
export { GroupHeader, type GroupHeaderProps } from "./GroupHeader.tsx";
export { RowLabel, type RowLabelProps } from "./RowLabel.tsx";
export { SectionHeader, type SectionHeaderProps } from "./SectionHeader.tsx";
export { FoldButton, FoldChevron, rowClick, type Fold } from "./fold.tsx";
