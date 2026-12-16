import { withFeature } from "../azdo/feature";
import type {
  GitRef,
  GitRepository,
  PolicyConfiguration,
  PolicyEvaluation,
  PullRequestAnswer,
} from "../core/answers";
import { headsName } from "../core/branches/key";
import { itemsOfBranch } from "../core/branches/workingOn";
import type { WorkItemCard } from "../core/myWork/model";
import {
  ciDocument,
  failedBuildId,
  failedTask,
  firstErrorLine,
  logWindow,
  type TimelineRecord,
} from "../core/pullRequests/ciLog";
import {
  STRATEGY_LABEL,
  allowedStrategies,
  completeEffects,
  completionOptions,
  openChildren,
  openChildrenWarnings,
  optionDefaults,
  strategyOrder,
  type CompleteOptions,
  type MergeStrategy,
} from "../core/pullRequests/complete";
import {
  commitDescription,
  createBody,
  createEffects,
  newPullRequest,
  type NewPullRequest,
} from "../core/pullRequests/create";
import { parseWithTemplate } from "../core/naming/fill";
import {
  askNameValues,
  mismatchWarning,
  type NamingPattern,
  type NamingSettings,
  type NamingUi,
} from "./namingFlow";
import { prNotes, type PrNoteSource } from "../core/pullRequests/notes";
import { retargetReason } from "../core/pullRequests/retarget";
import type { Known, PullRequestFact } from "../core/sidebar/inputs";

// The write slice of 008 (stories 2, 3 and 4): create and publish a pull request, complete it or
// set auto-complete, cancel auto-complete, and read why the CI failed. The flows speak to VS Code
// through the ports below (no `vscode` import here), so they are tested with fakes;
// `pullRequestUi.ts` is the real implementation. Every write is asked for and names its effects
// (constitution III); a refusal of the server is shown as it is (FR-004).

const FEATURE = "pull requests";

export const PUSH = "Push";
export const PUBLISH = "Publish";
export const CANCEL_AUTO_COMPLETE = "Cancel auto-complete";
export const OPEN_IN_BROWSER = "Open in browser";
export const OPEN_RUN = "Open run in browser";

export interface PullRequestContext {
  org: string;
  project: string;
  projectId: string;
  meId: string;
  /** The listed cards: titles for the new PR, open children for the completion. */
  cards: readonly Pick<WorkItemCard, "id" | "title" | "rows" | "branchRefs">[];
  /** The user's pull requests (008's facts), for the pick and for "already open". */
  mine: Known<PullRequestFact[]>;
  /** The repository of this window, when it is an Azure Repos one. */
  windowRepo?: { org: string; project: string; repo: string };
  /** The branch checked out in this window. */
  currentBranch?: string;
  /** 020: the behind counts and default branches the notes of my PRs come from. */
  notes?: PrNoteSource;
}

export interface PullRequestApi {
  repositories(org: string, project: string): Promise<GitRepository[]>;
  refs(org: string, repoId: string): Promise<{ refs: GitRef[]; complete: boolean }>;
  refHead(org: string, repoId: string, branch: string): Promise<string | undefined>;
  policies(org: string, project: string): Promise<PolicyConfiguration[]>;
  pullRequest(org: string, id: number): Promise<PullRequestAnswer>;
  workItemIds(org: string, repoId: string, prId: number): Promise<number[]>;
  evaluations(
    org: string,
    project: string,
    projectId: string,
    prId: number,
  ): Promise<PolicyEvaluation[]>;
  /** 025 FR-016 (API-PR-23): the comments of the commits of `source` not in `target`, newest first. */
  commitComments(org: string, repoId: string, target: string, source: string): Promise<string[]>;
  create(
    org: string,
    repoId: string,
    body: ReturnType<typeof createBody>,
  ): Promise<PullRequestAnswer>;
  publish(org: string, repoId: string, prId: number): Promise<PullRequestAnswer>;
  complete(
    org: string,
    repoId: string,
    prId: number,
    seenCommit: string,
    options: ReturnType<typeof completionOptions>,
  ): Promise<{ stale: false; pr: PullRequestAnswer } | { stale: true }>;
  setAutoComplete(
    org: string,
    repoId: string,
    prId: number,
    meId: string,
    options: ReturnType<typeof completionOptions>,
  ): Promise<PullRequestAnswer>;
  cancelAutoComplete(org: string, repoId: string, prId: number): Promise<PullRequestAnswer>;
  restartMerge(org: string, repoId: string, prId: number): Promise<PullRequestAnswer>;
  retarget(
    org: string,
    repoId: string,
    prId: number,
    targetBranch: string,
  ): Promise<PullRequestAnswer>;
  timeline(org: string, project: string, buildId: number): Promise<TimelineRecord[]>;
  logLineCount(
    org: string,
    project: string,
    buildId: number,
    logId: number,
  ): Promise<number | undefined>;
  logLines(
    org: string,
    project: string,
    buildId: number,
    logId: number,
    startLine: number,
    endLine: number,
  ): Promise<string>;
}

export interface PickItem<K extends string> {
  key: K;
  label: string;
  description?: string;
  detail?: string;
}

/** One step of the completion quick pick. */
export interface StepSpec {
  title: string;
  placeholder: string;
  /** 1-based, of `of`. */
  step: number;
  of: number;
  canPickMany: boolean;
  /** The items for the keys picked now (step 2 shows a warning only while an option is picked). */
  items: (picked: readonly string[]) => (PickItem<string> & { pickable?: boolean })[];
  picked: readonly string[];
  /** A back button between steps. */
  back: boolean;
}

export type StepResult = { kind: "next"; keys: string[] } | { kind: "back" } | { kind: "cancel" };

/** One native quick pick kept open between the steps (plan.md, Write slice). */
export interface StepSession {
  show(spec: StepSpec): Promise<StepResult>;
  close(): void;
}

export interface PullRequestUi extends NamingUi {
  inputTitle(o: {
    title: string;
    value: string;
    prompt: string;
    /** 025 FR-017: a warning under the box (the title is still accepted). */
    warn?: (title: string) => string | undefined;
  }): Promise<string | undefined>;
  pick<K extends string>(o: {
    title: string;
    placeholder: string;
    items: readonly PickItem<K>[];
  }): Promise<K | undefined>;
  steps(): StepSession;
  /** A modal; resolves to the button pressed, undefined on Cancel or Escape. */
  modal(o: {
    message: string;
    detail?: string;
    buttons: readonly string[];
  }): Promise<string | undefined>;
  info(message: string, ...buttons: string[]): Promise<string | undefined>;
  warn(message: string): Promise<void>;
  error(message: string): Promise<void>;
  /** The read-only `romeo-azdo-ci:` document. */
  showLog(name: string, content: string): Promise<void>;
  openExternal(url: string): Promise<void>;
}

/** The clone of this window, for pushing a branch the server does not have. */
export interface PushRepo {
  push(branch: string): Promise<void>;
}

export interface PullRequestNaming extends NamingSettings, NamingPattern {
  /** `pullRequests.titleTemplate`; empty keeps the item's title. */
  titleTemplate(): string;
  /** `branches.nameTemplate`, to read the placeholders back from the source branch. */
  branchTemplate(): string;
}

export interface PullRequestDeps {
  context(): PullRequestContext | undefined;
  /** `romeo-azdo.pullRequests.createAsDraft`. */
  createAsDraft(): boolean;
  /** `romeo-azdo.pullRequests.describeCommits` (off): the description lists the branch's commits. */
  describeCommits(): boolean;
  api: PullRequestApi;
  ui: PullRequestUi;
  /** 025 US5: the title template, lists and pattern; absent: the title is made as in 020. */
  naming?: PullRequestNaming;
  local(remote: { org: string; project: string; repo: string }): Promise<PushRepo | undefined>;
  /** After a write: read the pull request again and refresh the sidebar. */
  changed(repoIds: readonly string[]): void;
  pullRequestUrl(c: PullRequestContext, repoName: string, id: number): string;
  buildUrl(c: PullRequestContext, buildId: number): string;
  /** Between the reads that wait for a queued completion. */
  sleep(ms: number): Promise<void>;
  /** 020: where a card shows busy, done, refused or failed for Restart merge and Retarget. */
  outcome?(event: PrWriteEvent): void;
}

/**
 * What a Restart merge or Retarget tells the card (020 FR-004), keyed by the PR: `busy` from the
 * confirmation to the end, then `done`, `refused` (the PR changed since the card was shown; `message`
 * says why) or `failed` (the server's message). Cancelling the modal emits nothing.
 */
export interface PrWriteEvent {
  key: string;
  action: "restartMerge" | "retarget";
  state: "busy" | "done" | "refused" | "failed";
  message?: string;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const why = (e: unknown) => (e instanceof Error ? e.message : "Unknown error.");
const feature = <T>(fn: () => Promise<T>) => withFeature(FEATURE, fn);
const branchOf = (ref: string) => ref.replace(/^refs\/heads\//, "");

/** `<repoId>/<id>` of a pull request key, undefined when it is not one. */
export function parseKey(key: string): { repoId: string; id: number } | undefined {
  const m = /^([^/\s]+)\/([1-9][0-9]{0,9})$/.exec(key);
  return m ? { repoId: m[1]!, id: Number(m[2]) } : undefined;
}

/** The pull request a command acts on: the card's, else a pick among the user's active ones. */
async function choose(
  deps: PullRequestDeps,
  ctx: PullRequestContext,
  key: string | undefined,
  title: string,
  fits: (pr: PullRequestFact) => boolean,
): Promise<{ repoId: string; id: number } | undefined> {
  if (key !== undefined) return parseKey(key);
  const prs =
    ctx.mine.status === "known"
      ? ctx.mine.value.filter((p) => p.status === "active" && fits(p))
      : [];
  if (prs.length === 0) {
    await deps.ui.info(
      ctx.mine.status === "known"
        ? "None of your pull requests is open for this."
        : "Your pull requests are not known yet. Refresh and try again.",
    );
    return undefined;
  }
  const picked = await deps.ui.pick({
    title,
    placeholder: "Pull request",
    items: prs.map((p) => ({
      key: p.key,
      label: `!${p.id} ${p.title}`,
      description: `${p.repoName}: ${p.statusLabel}`,
    })),
  });
  return picked === undefined ? undefined : parseKey(picked);
}

/** The pull request as it is now; an error is shown and undefined returned. */
async function read(
  deps: PullRequestDeps,
  ctx: PullRequestContext,
  id: number,
): Promise<PullRequestAnswer | undefined> {
  try {
    return await feature(() => deps.api.pullRequest(ctx.org, id));
  } catch (e) {
    await deps.ui.error(`!${id} could not be read: ${why(e)}`);
    return undefined;
  }
}

// ---- Create (story 2)

/** `romeo-azdo.createPullRequest`: the checked-out branch of the repository of this window. */
export async function createPullRequest(deps: PullRequestDeps): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const w = ctx.windowRepo;
  if (!w || !same(w.org, ctx.org) || !same(w.project, ctx.project))
    return ui.error(
      "No clone of a repository of this project is open in this window: a pull request is made from a checked-out branch.",
    );
  const branch = ctx.currentBranch;
  if (!branch) return ui.error("Check out the branch the pull request is made from first.");

  let repo: GitRepository | undefined;
  try {
    repo = (await feature(() => api.repositories(ctx.org, ctx.project))).find((r) =>
      same(r.name, w.repo),
    );
  } catch (e) {
    return ui.error(`The repositories could not be read: ${why(e)}`);
  }
  if (!repo) return ui.error(`${w.repo} was not found in this project.`);
  const target = repo;
  const defaultBranch = target.defaultBranch ? headsName(target.defaultBranch) : undefined;
  if (!defaultBranch) return ui.error(`${target.name} has no default branch yet.`);
  if (branch === defaultBranch)
    return ui.error(`${branch} is the default branch of ${target.name}: check out another branch.`);

  return makePullRequest(deps, ctx, target, defaultBranch, branch, w);
}

/**
 * A branch row's Create PR: the branch of a repository by id, made on the server with no
 * checkout. No window repository and no push step: the row only offers it for a branch the server
 * has (013 research R4).
 */
export async function createPullRequestFor(
  deps: PullRequestDeps,
  { repoId, branch }: { repoId: string; branch: string },
): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  let repo: GitRepository | undefined;
  try {
    repo = (await feature(() => api.repositories(ctx.org, ctx.project))).find((r) =>
      same(r.id, repoId),
    );
  } catch (e) {
    return ui.error(`The repositories could not be read: ${why(e)}`);
  }
  if (!repo) return ui.error("The repository was not found in this project.");
  const target = repo;
  const defaultBranch = target.defaultBranch ? headsName(target.defaultBranch) : undefined;
  if (!defaultBranch) return ui.error(`${target.name} has no default branch yet.`);
  if (branch === defaultBranch)
    return ui.error(`${branch} is the default branch of ${target.name}: pick another branch.`);
  return makePullRequest(deps, ctx, target, defaultBranch, branch, undefined);
}

/** The two entries share this: the open-PR check, the push offer (only with a local `remote`), the title, draft or publish, and the target. */
async function makePullRequest(
  deps: PullRequestDeps,
  ctx: PullRequestContext,
  target: GitRepository,
  defaultBranch: string,
  branch: string,
  remote: { org: string; project: string; repo: string } | undefined,
): Promise<void> {
  const { ui, api } = deps;
  const open =
    ctx.mine.status === "known"
      ? ctx.mine.value.find(
          (p) => p.status === "active" && same(p.repoId, target.id) && p.sourceBranch === branch,
        )
      : undefined;
  if (open) {
    const choice = await ui.info(`!${open.id} is already open for ${branch}.`, OPEN_IN_BROWSER);
    if (choice === OPEN_IN_BROWSER)
      await ui.openExternal(deps.pullRequestUrl(ctx, target.name, open.id));
    return;
  }

  // A branch the server does not have: offer to push it first.
  if (remote)
    try {
      const head = await feature(() => api.refHead(ctx.org, target.id, branch));
      if (head === undefined) {
        const choice = await ui.modal({
          message: `${branch} is not on the server. Push it to ${target.name}?`,
          detail: "The branch is pushed as it is, with its commits. Nothing else changes.",
          buttons: [PUSH],
        });
        if (choice !== PUSH) return;
        const local = await deps.local(remote);
        if (!local)
          return ui.error(`${branch} could not be pushed: no clone of ${target.name} is open.`);
        try {
          await local.push(branch);
        } catch (e) {
          return ui.error(`${branch} could not be pushed, so no pull request was made: ${why(e)}`);
        }
      }
    } catch (e) {
      return ui.error(`${branch} could not be looked up on the server: ${why(e)}`);
    }

  const itemIds = itemsOfBranch({ repoId: target.id, branch }, ctx.cards);
  const naming = deps.naming;
  const template = naming?.titleTemplate() ?? "";
  let values: Record<string, string> = {};
  if (naming && template !== "") {
    const asked = await askNameValues(ui, naming, {
      template,
      known: ["id", "ids", "title"],
      fromBranch: parseWithTemplate(naming.branchTemplate(), branch),
    });
    if (asked === undefined) return;
    values = asked;
  }
  let draft: NewPullRequest = newPullRequest({
    branch,
    target: defaultBranch,
    itemIds,
    cards: ctx.cards,
    createAsDraft: deps.createAsDraft(),
    titleTemplate: template,
    values,
  });
  const pattern = naming?.pattern();
  const title = await ui.inputTitle({
    title: `${template === "" ? "" : `${template}: `}Pull request from ${branch} into ${draft.target}`,
    value: draft.title,
    prompt: "Title",
    ...(pattern ? { warn: (t: string) => mismatchWarning(pattern, t) } : {}),
  });
  if (title === undefined) return;
  draft = { ...draft, title: title.trim() === "" ? draft.title : title.trim() };

  for (;;) {
    const effects = (isDraft: boolean) => createEffects({ ...draft, isDraft }).join("\n");
    const create: PickItem<"draft" | "publish">[] = [
      { key: "draft", label: "Create as draft", detail: effects(true) },
      { key: "publish", label: "Create and publish", detail: effects(false) },
    ];
    if (!deps.createAsDraft()) create.reverse();
    const choice = await ui.pick<"draft" | "publish" | "target">({
      title: `Create "${draft.title}": ${draft.source} into ${draft.target}`,
      placeholder: "Choose what to do",
      items: [
        ...create,
        {
          key: "target",
          label: "Change target…",
          description: `now ${draft.target}`,
        },
      ],
    });
    if (choice === undefined) return;
    if (choice === "target") {
      let names: string[];
      try {
        const { refs } = await feature(() => api.refs(ctx.org, target.id));
        names = refs.flatMap((r) => headsName(r.name) ?? []).filter((n) => n !== branch);
      } catch (e) {
        await ui.error(`The branches could not be read: ${why(e)}`);
        continue;
      }
      const picked = await ui.pick({
        title: "Target branch",
        placeholder: "The pull request merges into…",
        items: names
          .sort((a, b) => a.localeCompare(b))
          .map((n) => ({ key: n, label: n, description: n === draft.target ? "current" : "" })),
      });
      if (picked !== undefined) draft = { ...draft, target: picked };
      continue;
    }
    draft = { ...draft, isDraft: choice === "draft" };
    break;
  }

  // FR-016: with `describeCommits` on, the description lists the branch's commits; a failed read leaves it empty.
  if (deps.describeCommits()) {
    try {
      const comments = await feature(() =>
        api.commitComments(ctx.org, target.id, draft.target, draft.source),
      );
      draft = { ...draft, description: commitDescription(comments) };
    } catch {
      // no description: the pull request is still made
    }
  }
  let made: PullRequestAnswer;
  try {
    made = await feature(() => api.create(ctx.org, target.id, createBody(draft)));
  } catch (e) {
    return ui.error(`The pull request was not created: ${why(e)}`);
  }
  deps.changed([target.id]);
  const choice = await ui.info(
    `Created !${made.pullRequestId} ${draft.isDraft ? "as a draft" : "and published it"}: ${draft.source} into ${draft.target}.`,
    OPEN_IN_BROWSER,
  );
  if (choice === OPEN_IN_BROWSER)
    await ui.openExternal(deps.pullRequestUrl(ctx, target.name, made.pullRequestId));
}

// ---- Publish (story 2)

/** `romeo-azdo.publishPullRequest`. */
export async function publishPullRequest(deps: PullRequestDeps, key?: string): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const ref = await choose(deps, ctx, key, "Publish a pull request", (p) => p.isDraft && p.mine);
  if (!ref) return;
  const pr = await read(deps, ctx, ref.id);
  if (!pr) return;
  if (pr.status !== "active") return ui.error(`!${pr.pullRequestId} is not open.`);
  if (pr.isDraft !== true) {
    await ui.info(`!${pr.pullRequestId} is already published.`);
    return;
  }
  const ok = await ui.modal({
    message: `Publish !${pr.pullRequestId} ${pr.title}?`,
    detail: `Reviewers are asked and the policies of ${branchOf(pr.targetRefName)} start.`,
    buttons: [PUBLISH],
  });
  if (ok !== PUBLISH) return;
  try {
    await feature(() => api.publish(ctx.org, pr.repository.id, pr.pullRequestId));
  } catch (e) {
    return ui.error(`!${pr.pullRequestId} was not published: ${why(e)}`);
  }
  deps.changed([pr.repository.id]);
  await ui.info(`!${pr.pullRequestId} is published.`);
}

// ---- Complete and auto-complete (story 3)

const DELETE_KEY = "delete";
const ITEMS_KEY = "items";
const WAIT_MS = 2000;
const WAITS = 6;

/** `romeo-azdo.completePullRequest` and `romeo-azdo.autoCompletePullRequest`. */
export async function completePullRequest(
  deps: PullRequestDeps,
  key: string | undefined,
  auto: boolean,
  /** The source commit the caller saw (a notification's poll): sent as the head to complete. */
  seenCommit?: string,
): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const ref = await choose(
    deps,
    ctx,
    key,
    auto ? "Set auto-complete on a pull request" : "Complete a pull request",
    (p) => p.mine && !p.isDraft && (auto ? !p.autoComplete : true),
  );
  if (!ref) return;
  const pr = await read(deps, ctx, ref.id);
  if (!pr) return;
  const id = pr.pullRequestId;
  if (pr.status !== "active") return ui.error(`!${id} is not open.`);
  if (pr.isDraft === true) return ui.error(`!${id} is a draft: publish it first.`);
  if (pr.mergeStatus === "conflicts")
    return ui.error(`!${id} has conflicts with ${branchOf(pr.targetRefName)}: resolve them first.`);
  if (auto && pr.autoCompleteSetBy) {
    await ui.info(`Auto-complete is already set on !${id}.`);
    return;
  }
  const seen = seenCommit || pr.lastMergeSourceCommit?.commitId;
  if (!seen) return ui.error(`!${id} has no merge to complete yet: refresh in a moment.`);

  // What the steps show: the strategies the target allows, the default branch, the linked items.
  // A policy or repository that cannot be read leaves the defaults (constitution II): the server
  // refuses what it forbids.
  const repoId = pr.repository.id;
  const [policies, repos, itemIds] = await Promise.all([
    feature(() => api.policies(ctx.org, ctx.project)).catch((): PolicyConfiguration[] => []),
    feature(() => api.repositories(ctx.org, ctx.project)).catch((): GitRepository[] => []),
    feature(() => api.workItemIds(ctx.org, repoId, id)).catch((): number[] => []),
  ]);
  const defaultRef = repos.find((r) => same(r.id, repoId))?.defaultBranch;
  const allowed = strategyOrder(
    allowedStrategies(policies, repoId, pr.targetRefName, defaultRef),
    pr,
  );
  if (allowed.length === 0)
    return ui.error(`${branchOf(pr.targetRefName)} allows no merge strategy: ask its owners.`);
  const defaults = optionDefaults(pr, defaultRef);
  const warnings = openChildrenWarnings(openChildren(itemIds, ctx.cards));

  let strategy: MergeStrategy = allowed[0]!;
  let options = { deleteSourceBranch: defaults.deleteSourceBranch, completeWorkItems: false };
  const choice = (): CompleteOptions => ({ strategy, ...options });
  const session = ui.steps();
  const title = `${auto ? "Auto-complete" : "Complete"} !${id} ${pr.title}`;
  const first = allowed.length === 1 ? 2 : 1;
  let step = first;
  let confirmed = false;
  try {
    while (step >= first && step <= 3) {
      if (step === 1) {
        const r = await session.show({
          title,
          placeholder: "Merge strategy",
          step: 1,
          of: 3,
          canPickMany: false,
          back: false,
          picked: [strategy],
          items: () => allowed.map((s) => ({ key: s, label: STRATEGY_LABEL[s] })),
        });
        if (r.kind === "cancel") return;
        if (r.kind === "next") strategy = allowed.find((s) => s === r.keys[0]) ?? strategy;
        step = r.kind === "back" ? step - 1 : step + 1;
      } else if (step === 2) {
        const r = await session.show({
          title,
          placeholder: "Options",
          step: 2,
          of: 3,
          canPickMany: true,
          back: first === 1,
          picked: [
            ...(options.deleteSourceBranch ? [DELETE_KEY] : []),
            ...(options.completeWorkItems ? [ITEMS_KEY] : []),
          ],
          items: (picked) => [
            {
              key: DELETE_KEY,
              label: "Delete source branch",
              description: branchOf(pr.sourceRefName),
              pickable: true,
            },
            {
              key: ITEMS_KEY,
              label: "Complete linked work items",
              description:
                itemIds.length === 0 ? "none linked" : itemIds.map((i) => `#${i}`).join(", "),
              pickable: true,
            },
            ...(picked.includes(ITEMS_KEY)
              ? warnings.map((w, n) => ({
                  key: `warning${n}`,
                  label: `$(warning) ${w}`,
                  pickable: false,
                }))
              : []),
          ],
        });
        if (r.kind === "cancel") return;
        if (r.kind === "next")
          options = {
            deleteSourceBranch: r.keys.includes(DELETE_KEY),
            completeWorkItems: r.keys.includes(ITEMS_KEY),
          };
        step = r.kind === "back" ? step - 1 : step + 1;
      } else {
        const r = await session.show({
          title,
          placeholder: "Press Enter to confirm",
          step: 3,
          of: 3,
          canPickMany: false,
          back: true,
          picked: [],
          items: () => [
            {
              key: "confirm",
              label: completeEffects(pr, choice(), itemIds, auto),
              detail: auto
                ? "Azure DevOps completes it when every policy passes. You can cancel it later."
                : `The source branch is at ${seen.slice(0, 8)}; if someone pushes before you confirm, nothing is completed.`,
            },
          ],
        });
        if (r.kind === "cancel") return;
        if (r.kind === "back") step -= 1;
        else {
          confirmed = true;
          break;
        }
      }
    }
  } finally {
    session.close();
  }
  if (!confirmed) return;

  const body = completionOptions(choice());
  if (auto) {
    try {
      await feature(() => api.setAutoComplete(ctx.org, repoId, id, ctx.meId, body));
    } catch (e) {
      return ui.error(`Auto-complete was not set on !${id}: ${why(e)}`);
    }
    deps.changed([repoId]);
    await ui.info(`!${id} will complete by itself when its policies pass.`);
    return;
  }
  let done: Awaited<ReturnType<PullRequestApi["complete"]>>;
  try {
    done = await feature(() => api.complete(ctx.org, repoId, id, seen, body));
  } catch (e) {
    return ui.error(`!${id} was not completed: ${why(e)}`);
  }
  if (done.stale) {
    deps.changed([repoId]);
    return ui.warn(
      `Someone pushed to ${branchOf(pr.sourceRefName)} after you opened this, so !${id} was not completed. Look at the new changes and complete it again.`,
    );
  }
  // The server answers before the merge: read until it is done.
  let latest: PullRequestAnswer = done.pr;
  for (let n = 0; n < WAITS && latest.status === "active"; n++) {
    await deps.sleep(WAIT_MS);
    try {
      latest = await feature(() => api.pullRequest(ctx.org, id));
    } catch {
      break;
    }
  }
  deps.changed([repoId]);
  if (latest.status === "completed") await ui.info(`!${id} is completed.`);
  else if (latest.mergeStatus === "conflicts")
    await ui.warn(`!${id} was not completed: it has conflicts. Resolve them and try again.`);
  else
    await ui.info(
      `!${id} is being completed. The sidebar shows it as soon as Azure DevOps is done.`,
    );
}

/** `romeo-azdo.cancelAutoComplete`. */
export async function cancelAutoComplete(deps: PullRequestDeps, key?: string): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const ref = await choose(deps, ctx, key, "Cancel auto-complete", (p) => p.mine && p.autoComplete);
  if (!ref) return;
  const pr = await read(deps, ctx, ref.id);
  if (!pr) return;
  if (!pr.autoCompleteSetBy) {
    await ui.info(`Auto-complete is not set on !${pr.pullRequestId}.`);
    return;
  }
  const ok = await ui.modal({
    message: `Cancel auto-complete on !${pr.pullRequestId} ${pr.title}?`,
    detail: `It will no longer complete by itself when its policies pass. The pull request stays open.`,
    buttons: [CANCEL_AUTO_COMPLETE],
  });
  if (ok !== CANCEL_AUTO_COMPLETE) return;
  try {
    await feature(() => api.cancelAutoComplete(ctx.org, pr.repository.id, pr.pullRequestId));
  } catch (e) {
    return ui.error(`Auto-complete was not cancelled on !${pr.pullRequestId}: ${why(e)}`);
  }
  deps.changed([pr.repository.id]);
  await ui.info(`Auto-complete is cancelled on !${pr.pullRequestId}.`);
}

// ---- Restart merge and Retarget (020 story 2)

export const RESTART_MERGE = "Restart merge";
export const RETARGET = "Retarget";

/** The user's active PR a card showed: the facts it was drawn from, for what changed since. */
function shown(
  ctx: PullRequestContext,
  ref: { repoId: string; id: number },
): PullRequestFact | undefined {
  if (ctx.mine.status !== "known") return undefined;
  return ctx.mine.value.find(
    (p) => p.status === "active" && p.mine && same(p.repoId, ref.repoId) && p.id === ref.id,
  );
}

/**
 * The shared part: confirm, then ONE re-read and a refusal if the PR changed since the card was
 * shown (`sourceCommit`; `target` for Retarget), then ONE PATCH, then the box refresh. Never a write
 * before the confirmation (constitution III).
 */
async function writeWithGuard(
  deps: PullRequestDeps,
  ctx: PullRequestContext,
  fact: PullRequestFact,
  o: {
    action: PrWriteEvent["action"];
    confirm: { message: string; detail: string; button: string };
    target?: string;
    write: () => Promise<unknown>;
    done: string;
    failed: string;
  },
): Promise<void> {
  const { ui } = deps;
  const emit = (state: PrWriteEvent["state"], message?: string) =>
    deps.outcome?.({ key: fact.key, action: o.action, state, ...(message ? { message } : {}) });
  const ok = await ui.modal({ ...o.confirm, buttons: [o.confirm.button] });
  if (ok !== o.confirm.button) return;
  emit("busy");
  const pr = await read(deps, ctx, fact.id);
  if (!pr) return emit("failed", `#${fact.id} could not be read, so nothing was changed.`);
  const sourceNow = pr.lastMergeSourceCommit?.commitId;
  const reason =
    pr.status !== "active"
      ? `#${fact.id} is no longer open.`
      : sourceNow !== fact.sourceCommit
        ? `The source branch of #${fact.id} was pushed to since the card was shown.`
        : o.target !== undefined && branchOf(pr.targetRefName) !== o.target
          ? `The target of #${fact.id} is now ${branchOf(pr.targetRefName)}, not ${o.target}.`
          : undefined;
  if (reason) {
    const message = `${reason} Nothing was changed: check the card and try again.`;
    await ui.warn(message);
    deps.changed([pr.repository.id]);
    return emit("refused", message);
  }
  try {
    await feature(o.write);
  } catch (e) {
    const message = `${o.failed}: ${why(e)}`;
    await ui.error(message);
    return emit("failed", message);
  }
  deps.changed([pr.repository.id]);
  emit("done");
  await ui.info(o.done);
}

/**
 * `romeo-azdo.restartPullRequestMerge` (API-PR-18): the merge runs again against the latest target,
 * which finds conflicts with the commits added since. The branch is not changed, so the behind note
 * stays until the source is pushed to.
 */
export async function restartPullRequestMerge(deps: PullRequestDeps, key?: string): Promise<void> {
  const ctx = deps.context();
  if (!ctx) return deps.ui.error("Connect to an Azure DevOps project first.");
  const notes = ctx.notes;
  const ref = await choose(
    deps,
    ctx,
    key,
    "Restart merge",
    (p) => p.mine && notes !== undefined && prNotes(p, mineOf(ctx), notes).behind !== undefined,
  );
  if (!ref) return;
  const fact = shown(ctx, ref);
  if (!fact) {
    await deps.ui.info(`#${ref.id} is not one of your open pull requests.`);
    return;
  }
  const behind = notes ? prNotes(fact, mineOf(ctx), notes).behind : undefined;
  const target = fact.targetBranch ?? "its target";
  return writeWithGuard(deps, ctx, fact, {
    action: "restartMerge",
    confirm: {
      message: `Restart the merge of #${fact.id} ${fact.title}?`,
      detail: `Azure DevOps merges ${fact.sourceBranch} into ${target} again, so conflicts with the commits added to ${target} since show up. The branch is not changed${behind ? `: it stays ${behind.count} ${behind.count === 1 ? "commit" : "commits"} behind until you push to it` : ""}.`,
      button: RESTART_MERGE,
    },
    write: () => deps.api.restartMerge(ctx.org, fact.repoId, fact.id),
    done: `The merge of #${fact.id} is restarted.`,
    failed: `The merge of #${fact.id} was not restarted`,
  });
}

/** `romeo-azdo.retargetPullRequest` (API-PR-11): moves the PR to the repository's base branch. */
export async function retargetPullRequest(deps: PullRequestDeps, key?: string): Promise<void> {
  const ctx = deps.context();
  if (!ctx) return deps.ui.error("Connect to an Azure DevOps project first.");
  const notes = ctx.notes;
  const ref = await choose(
    deps,
    ctx,
    key,
    "Retarget pull request",
    (p) => p.mine && notes !== undefined && prNotes(p, mineOf(ctx), notes).retarget !== undefined,
  );
  if (!ref) return;
  const fact = shown(ctx, ref);
  if (!fact) {
    await deps.ui.info(`#${ref.id} is not one of your open pull requests.`);
    return;
  }
  const note = notes ? prNotes(fact, mineOf(ctx), notes).retarget : undefined;
  const from = fact.targetBranch;
  if (!note || from === undefined) {
    await deps.ui.info(`#${fact.id} has no reason to be retargeted.`);
    return;
  }
  return writeWithGuard(deps, ctx, fact, {
    action: "retarget",
    target: from,
    confirm: {
      message: `Retarget #${fact.id} ${fact.title} from ${from} to ${note.base}?`,
      detail: `${retargetReason(note)}. You may need to rebase the branch: the commits of ${from} were probably squash-merged, so they would appear again.`,
      button: RETARGET,
    },
    write: () => deps.api.retarget(ctx.org, fact.repoId, fact.id, note.base),
    done: `#${fact.id} now targets ${note.base}.`,
    failed: `#${fact.id} was not retargeted`,
  });
}

const mineOf = (ctx: PullRequestContext): readonly PullRequestFact[] =>
  ctx.mine.status === "known" ? ctx.mine.value : [];

// ---- Why the CI failed (story 4)

/** `romeo-azdo.showCiFailure`: read on demand only (FR-005). */
export async function showCiFailure(deps: PullRequestDeps, key?: string): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const ref = await choose(deps, ctx, key, "Why did the CI fail?", (p) => p.ci === "failed");
  if (!ref) return;
  try {
    const evaluations = await feature(() =>
      api.evaluations(ctx.org, ctx.project, ctx.projectId, ref.id),
    );
    const buildId = failedBuildId(evaluations);
    if (buildId === undefined) {
      await ui.info(`No failed build is named by the policies of !${ref.id}.`);
      return;
    }
    const runButtons = [OPEN_RUN];
    const records = await feature(() => api.timeline(ctx.org, ctx.project, buildId));
    const task = failedTask(records);
    if (!task?.log) {
      const c = await ui.info(
        `Build ${buildId} failed, but no step of it has a log to show.`,
        ...runButtons,
      );
      if (c === OPEN_RUN) await ui.openExternal(deps.buildUrl(ctx, buildId));
      return;
    }
    const logId = task.log.id;
    const errorLine = firstErrorLine(task);
    const count =
      errorLine === undefined
        ? await feature(() => api.logLineCount(ctx.org, ctx.project, buildId, logId))
        : undefined;
    const { startLine, endLine } = logWindow(errorLine, count);
    const text = await feature(() =>
      api.logLines(ctx.org, ctx.project, buildId, logId, startLine, endLine),
    );
    await ui.showLog(
      `pull-request-${ref.id}-build-${buildId}.log`,
      ciDocument({ prId: ref.id, buildId, task, startLine, text }),
    );
    const c = await ui.info(`Build ${buildId} failed at "${task.name}".`, ...runButtons);
    if (c === OPEN_RUN) await ui.openExternal(deps.buildUrl(ctx, buildId));
  } catch (e) {
    await ui.error(`The reason the CI failed could not be read: ${why(e)}`);
  }
}
