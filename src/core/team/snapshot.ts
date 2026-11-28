import type { PullRequestAnswer } from "../answers";
import type { WorkItem } from "../myWork/model";
import type { ProcessModel, TeamBacklogModel } from "../process/model";
import type { SprintGroup } from "../sprints/model";
import type { Person, UserRef } from "./people";
import type { CiState } from "./pullRequests";

// What the data layer of the whole team gives any view (015 FR-009): a snapshot, and what it
// needs to know of the host to load it. Plain data; nothing of the timeline.

/** What the host knows when the team data loads: the user, their project and chosen iterations. */
export interface TeamWorkContext {
  org: string;
  /** The project name (WIQL `@project`, API paths) and its id. */
  project: string;
  projectId: string;
  user: UserRef;
  /** Changes whenever the user's own data was loaded again (FR-007). */
  userRevision: number;
  /** The chosen iterations, with the teams that own them. */
  groups: readonly SprintGroup[];
  process: ProcessModel;
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined>;
}

/** An open PR that waits for a person's review (US3, TIMELINE-58). */
export interface WaitingPr {
  /** `<repoId lower-cased>/<id>`. Not necessarily in `pullRequests`: it is the active list's. */
  key: string;
  pr: PullRequestAnswer;
  /** The person is a required reviewer. */
  required: boolean;
  /** The user wrote it. */
  yours: boolean;
  /** When it was published: the creation date until the threads say better (TEAM-6). */
  publishedAt: string;
  /** Its publication is still being read: `publishedAt` is the creation date for now. */
  loading?: boolean;
}

export interface PersonWork {
  person: Person;
  /** The ticked team that brings them (the picker locks the row). */
  via?: string;
  /** The items assigned to them in the chosen iterations, by id: keys of `TeamSnapshot.items`. */
  itemIds: number[];
  waiting: WaitingPr[];
}

export type TeamState = "idle" | "loading" | "failed" | "ready";

export interface TeamSnapshot {
  /**
   * idle: nobody chosen, nothing asked. loading: a team's members or the work are being read
   * (the previous data, when there is some, stays). failed: the query or a batch failed.
   */
  state: TeamState;
  error?: string;
  /** The footer's text while loading. */
  loading?: string;
  /** The people shown, by name, the user excluded. */
  people: PersonWork[];
  /** Every item read: theirs, and the tasks under them. Items of the user's store are not here. */
  items: ReadonlyMap<number, WorkItem>;
  /** The linked PRs read, by `<repoId>/<id>`. */
  pullRequests: ReadonlyMap<string, PullRequestAnswer>;
  /** The CI state of the active published PRs known; a missing key is unknown. */
  ci: ReadonlyMap<string, CiState>;
  /**
   * The active list the reviewers come from was read whole: the waiting lists and "waiting on
   * reviewers" are claims only then. False (short, failed or unread list): no list and no claim
   * (constitution II); the store always says which.
   */
  reviewsKnown?: boolean;
  /**
   * A person or a team is chosen (whether or not it gives anyone to show). Only `false` lets a
   * view say "nobody chosen"; absent (before the first request) claims nothing.
   */
  chosen?: boolean;
  /** What the data was loaded with; `teamSections` classifies and groups with it. */
  context?: TeamWorkContext;
}

export const IDLE_SNAPSHOT: TeamSnapshot = {
  state: "idle",
  people: [],
  items: new Map(),
  pullRequests: new Map(),
  ci: new Map(),
};
