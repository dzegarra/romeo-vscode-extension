import type { TaskBranch } from "../../../core/cards/models.ts";
import type { PersonKey } from "../../../core/avatars/descriptor";
import type { MenuLevel } from "../../../core/menu/target";
import { Avatar } from "../Avatar/Avatar.tsx";
import { BranchIcon } from "../WorkItemCard/BranchIcon.tsx";
import { cx } from "../cx.ts";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { type Assignee, type StateInfo, type TypeInfo, isClosed } from "../types.ts";
import s from "./TaskRow.module.css";

export interface TaskRowProps {
  id: number;
  title: string;
  type: TypeInfo;
  /** The level the right-click menu keys on (017), from the team's backlog on the host. */
  menuLevel?: MenuLevel;
  state: StateInfo;
  /** "You" (no avatar: it is your list), a name, or undefined for unassigned. */
  assignee?: Assignee;
  /** The assignee's photo key (016). */
  personKey?: PersonKey;
  /** The branches the task links (021): one right-aligned icon before the avatar; none: no icon. */
  branch?: TaskBranch;
  /** 1, or 2 under a task-level item (shown one level indented). */
  depth?: 1 | 2;
  level?: number;
  selected?: boolean;
  focused?: boolean;
  hovered?: boolean;
  onOpen?: () => void;
}

export function TaskRow({
  id,
  title,
  type,
  menuLevel,
  state,
  assignee,
  personKey,
  branch,
  depth = 1,
  level = 4,
  selected,
  focused,
  hovered,
  onOpen,
}: TaskRowProps) {
  return (
    <li
      className={cx(
        s.root,
        isClosed(state) && s.closed,
        depth === 2 && s.deep,
        selected && s.selected,
        focused && s.focused,
        hovered && s.hovered,
      )}
      data-id={id}
      data-level={menuLevel}
      data-type-name={type.name}
      role="treeitem"
      aria-level={level}
      aria-selected={selected ?? false}
      tabIndex={focused ? 0 : -1}
      aria-label={`${type.name} ${id}, ${title}, ${state.name}, ${assignee ?? "Unassigned"}`}
      onClick={onOpen}
    >
      <StateMarker state={state} ringOnly size="sm" />
      <span className={s.title}>{title}</span>
      {branch ? <BranchIcon branch={branch} /> : null}
      {assignee === "You" ? null : <Avatar name={assignee} person={personKey} size="sm" />}
    </li>
  );
}
