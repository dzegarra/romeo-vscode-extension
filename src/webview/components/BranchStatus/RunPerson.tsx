import type { RunPerson as Person } from "../../../core/branches/branchStatus.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import s from "./BranchStatus.module.css";

/** Who started a run or merged the PR that broke the branch: an Avatar, the name in its tooltip. */
export function RunPerson({ person, role = "Started by" }: { person: Person; role?: string }) {
  return (
    <span title={`${role} ${person.name}${person.you ? " (you)" : ""}`} className={s.person}>
      <Avatar name={person.you ? "You" : person.name} size="xs" card={false} />
    </span>
  );
}
