/** The entries of the "Pick CI Run" quick pick (OLD `pickItems`). Pure */
import { BRANCH_SECTION, CURRENT_BRANCH_LABEL, MERGE_SECTION, type CiRunGroup } from "./ciTooltip";
import { runLabel, STATE_ICONS, testsUrl } from "./pipelines";

export interface CiPickEntry {
  label: string;
  separator?: true;
  detail?: string;
  url?: string;
}

function groupLabel(group: CiRunGroup): string {
  switch (group.kind) {
    case "pullRequest":
      return `PR ${group.pullRequestId}${group.current ? ` · ${CURRENT_BRANCH_LABEL}` : ""}`;
    case "merge":
      return `PR ${group.pullRequestId} merged into ${group.targetBranch}`;
    case "branch":
      return `${group.branch}${group.current ? ` · ${CURRENT_BRANCH_LABEL}` : ""}`;
  }
}

/** A separator per group (under the title of its section), then its runs. */
export function ciPickEntries(groups: readonly CiRunGroup[], now: Date): CiPickEntry[] {
  return groups.flatMap((group) => {
    const section = { merge: MERGE_SECTION, branch: BRANCH_SECTION, pullRequest: undefined }[
      group.kind
    ];
    const title = group.kind === "branch" ? undefined : group.title;
    return [
      { label: section ? `${section} · ${groupLabel(group)}` : groupLabel(group), separator: true },
      ...group.runs.map((run): CiPickEntry => {
        const label = runLabel(run, now);
        return {
          label: `${STATE_ICONS[run.state]} ${run.pipeline} · ${label.text}`,
          ...(title ? { detail: title } : {}),
          url: label.opensTests ? testsUrl(run.url) : run.url,
        };
      }),
    ];
  });
}
