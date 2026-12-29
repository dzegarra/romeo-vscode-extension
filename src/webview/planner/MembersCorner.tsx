// The corner of the Members capacity axis. It reads the open people itself, so that opening a person draws that
// person and these buttons, not the page.
import { memo } from "react";
import { peopleSteps } from "../../core/planner/people/foldLevels.ts";
import { BoardCorner } from "../components/BoardCorner/BoardCorner.tsx";
import { useCapacityUi } from "./capacityUiStore.ts";

export const MembersCorner = memo(function MembersCorner({
  people,
  canToday,
  onToday,
  onPeople,
}: {
  /** The ids of the people on the board. */
  people: readonly string[];
  canToday: boolean;
  onToday: () => void;
  /** The people to show open after a press. */
  onPeople: (ids: string[]) => void;
}) {
  const open = useCapacityUi((s) => s.openPeople);
  const { fold, unfold } = peopleSteps(people, open);
  return (
    <BoardCorner
      canFold={fold !== undefined}
      canUnfold={unfold !== undefined}
      canToday={canToday}
      onFold={() => fold && onPeople(fold)}
      onUnfold={() => unfold && onPeople(unfold)}
      onToday={onToday}
    />
  );
});
