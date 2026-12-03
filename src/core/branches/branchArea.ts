// What the host sends the sidebar for each watched branch (the `branchAreas` message, 024 T009):
// plain data, so both the host (which builds it from the branch runs store) and the webview (which
// draws it) import it. Pure.
import type { CoverageThresholds } from "../cards/coverage";
import type { BranchStatusModel } from "./branchStatus";

/** The area of one watched branch of one repository. */
export interface BranchAreaView {
  repositoryId: string;
  /** Name of the repository, written above the areas when several repositories are watched. */
  repository: string;
  /** Short name of the branch ("main"). */
  branch: string;
  status: BranchStatusModel;
  /** The user's coverage thresholds (`romeo-azdo.coverage.*`). */
  thresholds: CoverageThresholds;
}

/** Key of an area, for its fold state: repository + branch. */
export const branchAreaKey = (area: Pick<BranchAreaView, "repositoryId" | "branch">): string =>
  `${area.repositoryId}/${area.branch}`;
