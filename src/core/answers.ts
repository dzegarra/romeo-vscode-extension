// The raw answers of the Azure DevOps endpoints, as plain data: core/ builds its models from
// them and azdo/endpoints returns them. Only the parts the extension reads are typed.

export type StateCategory = "Proposed" | "InProgress" | "Resolved" | "Completed" | "Removed";

/** `GET _apis/work/processes/{id}/workitemtypes?$expand=states,behaviors` (API-PROCX-2). */
export interface ProcessWorkItemType {
  referenceName: string;
  name: string;
  customization: "system" | "inherited" | "custom";
  color?: string;
  icon?: string;
  isDisabled?: boolean;
  inherits?: string | null;
  states?: {
    id: string;
    name: string;
    color?: string;
    stateCategory: string;
    order?: number;
    hidden?: boolean;
    customizationType?: string;
  }[];
  behaviors?: { behavior: { id: string }; isDefault?: boolean }[];
}

/** `GET {project}/_apis/wit/workitemtypes/{type}/states` (API-PROC-8). */
export interface TypeState {
  name: string;
  color?: string;
  category: string;
}

/** `GET {project}/_apis/wit/workitemtypecategories` (API-PROC-6). */
export interface TypeCategory {
  referenceName: string;
  name: string;
  defaultWorkItemType?: { name: string };
  workItemTypes: { name: string }[];
}

export interface BacklogLevelAnswer {
  id: string;
  name: string;
  rank: number;
  type?: "portfolio" | "requirement" | "task";
  color?: string;
  isHidden?: boolean;
  workItemTypes: { name: string }[];
  defaultWorkItemType?: { name: string };
}

/** `GET {project}/{team}/_apis/work/backlogconfiguration` (API-PROC-1). */
export interface BacklogConfiguration {
  portfolioBacklogs: BacklogLevelAnswer[];
  requirementBacklog: BacklogLevelAnswer;
  taskBacklog: BacklogLevelAnswer;
  workItemTypeMappedStates: { workItemTypeName: string; states: Record<string, string> }[];
  backlogFields: { typeFields: Record<string, string> };
  bugsBehavior?: "off" | "asRequirements" | "asTasks";
  hiddenBacklogs?: string[];
}

export interface IterationRef {
  id: string;
  name: string;
  path?: string;
}

/** `GET {project}/{team}/_apis/work/teamsettings` (API-TEAM-4, API-TEAM-5). */
export interface TeamSettings {
  backlogIteration?: IterationRef;
  defaultIteration?: IterationRef | null;
  /** `@currentIteration` when the default follows the current sprint; then `defaultIteration` is its value today. */
  defaultIterationMacro?: string;
  bugsBehavior?: "off" | "asRequirements" | "asTasks";
  workingDays?: string[];
  backlogVisibilities?: Record<string, boolean>;
}

/** `GET {project}/{team}/_apis/work/teamsettings/teamfieldvalues` (API-TEAM-6). */
export interface TeamFieldValues {
  field: { referenceName: string };
  defaultValue: string | null;
  values: { value: string; includeChildren: boolean }[];
}

/** `GET {project}/{team}/_apis/work/teamsettings/iterations` (API-TEAM-7). */
export interface TeamIteration {
  id: string;
  name: string;
  path: string;
  attributes: {
    startDate?: string | null;
    finishDate?: string | null;
    timeFrame?: "past" | "current" | "future";
  };
}

/** A person as the identity reads answer them (API-PPL-1, API-TEAM-19). */
export interface IdentityRef {
  id: string;
  displayName: string;
  uniqueName?: string;
  /** The graph descriptor: the key of the person's photo (API-PPL-3). */
  descriptor?: string;
  _links?: { avatar?: { href?: string } };
}

/** `GET _apis/projects/{p}/teams/{t}/members` → `value` (API-PPL-1). */
export interface TeamMemberAnswer {
  identity: IdentityRef;
  isTeamAdmin?: boolean;
}

/** `GET …/iterations/{id}/capacities` (API-TEAM-19): `end` is the last day off, inclusive. */
export interface CapacityAnswer {
  teamMembers: {
    teamMember: IdentityRef;
    activities?: { capacityPerDay: number; name?: string | null }[];
    daysOff?: { start: string; end: string }[];
  }[];
  totalCapacityPerDay?: number;
  totalDaysOff?: number;
}

export interface ListAnswer<T> {
  count?: number;
  value: T[];
}

// ---- Git and policies (007)

/** `GET {project}/_apis/git/repositories` (API-GIT-1). */
export interface GitRepository {
  id: string;
  name: string;
  /** `refs/heads/main`; absent in an empty repository. */
  defaultBranch?: string;
  project?: { id: string; name: string };
}

/** One ref of `…/refs?filter=heads/` (API-GIT-2). */
export interface GitRef {
  name: string;
  objectId: string;
}

/** `GET {project}/_apis/policy/configurations` (API-PR-8). */
export interface PolicyConfiguration {
  id: number;
  isEnabled: boolean;
  type: { id: string };
  settings: {
    scope?: { repositoryId?: string | null; refName?: string; matchKind?: string }[];
    buildDefinitionId?: number;
    /** "Require a merge strategy" (API-PR-10): a strategy not named is not allowed. */
    allowNoFastForward?: boolean;
    allowSquash?: boolean;
    allowRebase?: boolean;
    allowRebaseMerge?: boolean;
  };
}

// ---- Pull requests (008)

/** A PR of the project list or read by id (API-PR-7, API-PR-9). */
export interface PullRequestAnswer {
  pullRequestId: number;
  repository: { id: string; name: string; project?: { id: string; name: string } };
  status: "active" | "completed" | "abandoned";
  isDraft?: boolean;
  title: string;
  /** The markdown description (025 FR-006 reads its length). */
  description?: string;
  createdBy: {
    id: string;
    displayName: string;
    uniqueName?: string;
    descriptor?: string;
    _links?: { avatar?: { href?: string } };
  };
  creationDate: string;
  closedDate?: string;
  sourceRefName: string;
  targetRefName: string;
  mergeStatus?: string;
  reviewers?: {
    id: string;
    displayName: string;
    uniqueName?: string;
    descriptor?: string;
    _links?: { avatar?: { href?: string } };
    vote: number;
    isRequired?: boolean;
    hasDeclined?: boolean;
    isContainer?: boolean;
  }[];
  autoCompleteSetBy?: { id: string };
  lastMergeSourceCommit?: { commitId: string };
  /** Head of the target branch at the last merge check: a build policy expires when it moves. */
  lastMergeTargetCommit?: { commitId: string };
  /** The merge commit: the `sourceVersion` of the PR's builds (API-BLD-2). */
  lastMergeCommit?: { commitId: string };
  /** The labels of the PR (API-PR-19); `active: false` is a removed one. */
  labels?: { name: string; active?: boolean }[];
  /** What completion will do, once set (API-PR-6, API-PR-10). */
  completionOptions?: {
    mergeStrategy?: string;
    deleteSourceBranch?: boolean;
    transitionWorkItems?: boolean;
  };
}

/** `policy/evaluations` of a PR (API-PR-3). */
export interface PolicyEvaluation {
  evaluationId: string;
  /** `queued`, `running`, `approved`, `rejected`, `notApplicable`, `broken`. */
  status: string;
  configuration: {
    isEnabled: boolean;
    isBlocking: boolean;
    type: { id: string; displayName?: string };
    /** The reviewers policy: how many approvals, and whether the author's own vote counts (API-PR-8). */
    settings?: { minimumApproverCount?: number; creatorVoteCounts?: boolean };
  };
  context?: {
    buildId?: number;
    /** A build policy whose run is out of date (the target moved). */
    isExpired?: boolean;
  };
}

/** One thread of a PR (API-PR-4). */
export interface PullRequestThread {
  id: number;
  status?: string;
  publishedDate?: string;
  lastUpdatedDate?: string;
  properties?: Record<string, { $value?: unknown } | undefined>;
  /** The people a system thread names, by the key its properties hold (`CodeReviewVotedByIdentity`). */
  identities?: Record<string, { displayName?: string; id?: string } | undefined>;
  comments?: {
    id?: number;
    commentType?: string;
    content?: string;
    isDeleted?: boolean;
    publishedDate?: string;
    author?: { id?: string; displayName?: string };
  }[];
}

/** One push (or other update) of a PR (API-PR-5, API-PR-13). */
export interface PullRequestIteration {
  id: number;
  createdDate: string;
  /** `push` was seen; others (`forcePush`, `refresh`…) are not verified. */
  reason?: string;
}

/** One commit of a PR, newest first (API-PR-16). */
export interface PullRequestCommit {
  commitId: string;
  committer?: { name?: string; email?: string; date?: string };
  author?: { name?: string; email?: string; date?: string };
  comment?: string;
}

/** A node of the iteration tree (API-TEAM-20); `attributes` only when the node has dates. */
export interface IterationNode {
  id: number;
  identifier: string;
  name: string;
  path?: string;
  hasChildren: boolean;
  attributes?: { startDate?: string; finishDate?: string };
  children?: IterationNode[];
}
