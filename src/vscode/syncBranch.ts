// Pull latest changes and Rebase over the default branch (017 US4, FR-011): port of the old
// project's commands/syncBranch.ts. Only the branch checked out in this window is touched, and
// nothing is ever pushed: after a rebase the branch needs a forced push, which the user does.
// A rebase that stops (conflicts) is left to Source Control. The flows speak to the clone through
// the ports below, so they are tested with fakes; `branchUi.ts` has the real ones.

/** The clone of this window. */
export interface SyncRepo {
  currentBranch(): string | undefined;
  /** Uncommitted changes (working tree, index or a merge in progress). */
  hasChanges(): boolean;
  /** The remote of the checked-out branch's upstream when known, else `origin`. */
  remote(): string;
  /** `pull` of the VS Code git API: the branch's upstream. */
  pull(): Promise<void>;
  fetch(remote: string, branch: string): Promise<void>;
  /** `git rebase <onto>` (the git API has no rebase). Throws the git message when it stops. */
  rebase(onto: string): Promise<void>;
}

export interface SyncUi {
  progress<T>(title: string, task: () => Promise<T>): Promise<T>;
  info(message: string): void;
  /** A modal warning with an OK button. */
  modal(message: string, detail: string): Promise<void>;
}

export interface SyncDeps {
  /** The clone of this window; none when no repository is open. */
  repo(): Promise<SyncRepo | undefined>;
  ui: SyncUi;
}

const why = (e: unknown) => (e instanceof Error ? e.message : "Unknown error.");

async function repositoryOn(deps: SyncDeps, branch: string): Promise<SyncRepo | undefined> {
  const repo = await deps.repo();
  if (!repo || repo.currentBranch() !== branch) {
    deps.ui.info(`${branch} is not the branch checked out in this window.`);
    return undefined;
  }
  return repo;
}

// Rule MENU-8
/** Pulls the latest changes of the branch checked out here (its upstream). */
export async function pullLatestChanges(deps: SyncDeps, branch: string): Promise<void> {
  const repo = await repositoryOn(deps, branch);
  if (!repo) return;
  try {
    await deps.ui.progress(`Pulling ${branch}…`, () => repo.pull());
  } catch (e) {
    await deps.ui.modal(`${branch} could not be pulled.`, why(e));
    return;
  }
  deps.ui.info(`Pulled the latest changes of ${branch}.`);
}

// Rule MENU-8
/**
 * Rebases the branch checked out here over the default branch of its repository, after fetching
 * it. Uncommitted changes stop it before anything runs; a rebase that stops is left to Source
 * Control. Nothing is pushed.
 */
export async function rebaseOverDefault(
  deps: SyncDeps,
  branch: string,
  defaultBranch: string | undefined,
): Promise<void> {
  const repo = await repositoryOn(deps, branch);
  if (!repo) return;
  if (!defaultBranch) {
    deps.ui.info("The default branch of this repository is not known.");
    return;
  }
  if (repo.hasChanges()) {
    deps.ui.info(
      `${branch} has uncommitted changes: commit or stash them first, then rebase again.`,
    );
    return;
  }
  const remote = repo.remote();
  const onto = `${remote}/${defaultBranch}`;
  try {
    await deps.ui.progress(`Rebasing ${branch} over ${onto}…`, async () => {
      await repo.fetch(remote, defaultBranch);
      await repo.rebase(onto);
    });
  } catch (e) {
    await deps.ui.modal(
      `The rebase of ${branch} over ${onto} did not finish.`,
      `${why(e)}\n\nWith conflicts, resolve them in Source Control and continue, or run git rebase --abort.`,
    );
    return;
  }
  deps.ui.info(
    `Rebased ${branch} over ${onto}. Push it with a forced push (--force-with-lease) when you are ready.`,
  );
}
