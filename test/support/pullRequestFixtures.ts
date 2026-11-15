import type {
  GitRef,
  GitRepository,
  ListAnswer,
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestThread,
} from "../../src/core/answers";
import type { PullRequestFact } from "../../src/core/sidebar/inputs";
import { pullRequest } from "../../src/core/sidebar/testing/facts";
import { loadFixture, type ProjectSlug } from "../fixtures";
import { ME } from "./myWorkFixtures";

// The pull requests and branches recorded after seeding the test organization (010 T036,
// `npm run record-fixtures -- --pull-requests`). A test helper: `factOf` fills only what the
// tests of 007 read; 008's own mapping is in 008's code.

export const PR_SLUGS = ["basic", "agile", "scrum", "cmmi", "agile-custom"] as const;
export type PrSlug = (typeof PR_SLUGS)[number];

/** The repository the seed used in each project (scripts/seed-pull-requests.mjs). */
export const SEED_REPO: Record<PrSlug, string> = {
  basic: "my-basic-project",
  agile: "playground",
  scrum: "my-scrum-project",
  cmmi: "my-cmmi-project",
  "agile-custom": "my-custom-project",
};

/** R1 of each project (docs/phase-one-validation.md; #51 in Custom). */
export const R1: Record<PrSlug, number> = {
  basic: 2,
  agile: 12,
  scrum: 24,
  cmmi: 36,
  "agile-custom": 51,
};

export interface RecordedPr {
  pullRequestId: number;
  status: "active" | "completed" | "abandoned";
  isDraft: boolean;
  title: string;
  sourceRefName: string;
  createdBy: { id: string; displayName: string };
  repository: { id: string; name: string };
}

const dir = (slug: ProjectSlug | PrSlug) => `${slug}/pullRequests/${SEED_REPO[slug as PrSlug]}`;

export const recordedRefs = (slug: PrSlug): GitRef[] =>
  loadFixture<ListAnswer<GitRef>>(`${dir(slug)}/refs.json`).value;

export const recordedPrs = (slug: PrSlug): RecordedPr[] =>
  loadFixture<ListAnswer<RecordedPr>>(`${dir(slug)}/pullrequests-all.json`).value;

/** The seed repository's id, from its recorded pull requests. */
export const repoIdOf = (slug: PrSlug): string => recordedPrs(slug)[0]!.repository.id;

export const repositoryOf = (slug: PrSlug): GitRepository => {
  const pr = recordedPrs(slug)[0]!;
  return { id: pr.repository.id, name: pr.repository.name, defaultBranch: "refs/heads/main" };
};

export function factOf(pr: RecordedPr, meId: string = ME): PullRequestFact {
  return pullRequest({
    repoId: pr.repository.id,
    repoName: pr.repository.name,
    id: pr.pullRequestId,
    key: `${pr.repository.id}/${pr.pullRequestId}`,
    title: pr.title,
    sourceBranch: pr.sourceRefName.replace(/^refs\/heads\//, ""),
    status: pr.status,
    isDraft: pr.isDraft,
    mine: pr.createdBy.id === meId,
  });
}

/** The recorded PRs as the endpoints type them. */
export const recordedAnswers = (slug: PrSlug): PullRequestAnswer[] =>
  loadFixture<ListAnswer<PullRequestAnswer>>(`${dir(slug)}/pullrequests-all.json`).value;

export const recordedEvaluations = (slug: PrSlug, prId: number): PolicyEvaluation[] =>
  loadFixture<ListAnswer<PolicyEvaluation>>(`${dir(slug)}/${prId}/policy-evaluations.json`).value;

export const recordedThreads = (slug: PrSlug, prId: number): PullRequestThread[] =>
  loadFixture<ListAnswer<PullRequestThread>>(`${dir(slug)}/${prId}/threads.json`).value;

/** The seeded PR whose source branch ends with `suffix` (`-ci-fail`, `finish-first`…). */
export function prByBranch(slug: PrSlug, suffix: string): PullRequestAnswer {
  const pr = recordedAnswers(slug).find((p) => p.sourceRefName.endsWith(suffix));
  if (!pr) throw new Error(`No seeded PR ending ${suffix} in ${slug}`);
  return pr;
}
