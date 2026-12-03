// The decisions of the break alert (OLD baseBranchAlert, the pure part): the modal of the new
// incidents, which PR broke it, what to offer. The status bar item and the modal themselves are in
// `src/vscode/branchAlert.ts`. Pure.
import {
  breakingRunText,
  brokenPipelineText,
  failureWithFiles,
  newIncidents,
  rememberIncidents,
  singleCulprit,
  type BranchHealth,
  type BrokenPipeline,
} from "./branchHealth";
import { hasFailedTests } from "../ci/pipelines";

export interface BranchModal {
  message: string;
  detail: string;
  /** The breaking PR, when one merge broke every new incident */
  pullRequestId?: number;
  /** The user's own merge broke it: the modal is blunt */
  mine: boolean;
}

/** The modal of new incidents: blunt about the PR when it is the user's own. */
export function branchModal(
  branch: string,
  incidents: readonly BrokenPipeline[],
  isMine: (pullRequestId: number) => boolean,
  now: Date,
): BranchModal {
  const culprit = singleCulprit({ branch, broken: [...incidents] });
  const mine = culprit !== undefined && isMine(culprit);
  const message = mine
    ? `🔥 Your merge broke ${branch}`
    : `🔥 ${branch} is broken. It must be fixed as soon as possible.`;
  const detail = incidents
    .map((pipeline) =>
      mine
        ? `${pipeline.pipeline} failed after ${breakingRunText(pipeline.brokenBy)}: ${failureWithFiles(pipeline, now)}.`
        : `❌ ${brokenPipelineText(pipeline, now)}\nBroken by ${breakingRunText(pipeline.brokenBy)}`,
    )
    .join("\n\n");
  return { message, detail, ...(culprit === undefined ? {} : { pullRequestId: culprit }), mine };
}

/** A button of the modal: its title and what it opens. */
export interface ModalAction {
  title: string;
  kind: "tests" | "run" | "pullRequest";
  url: string;
}

/** The buttons, in the design order: show tests (only with failed tests), open run, open the pull request. */
export function modalActions(
  first: BrokenPipeline,
  pullRequest: { id: number; url: string } | undefined,
  testsUrl: (runUrl: string) => string,
): ModalAction[] {
  return [
    ...(hasFailedTests(first.run)
      ? [{ title: "Show tests", kind: "tests" as const, url: testsUrl(first.run.url) }]
      : []),
    { title: "Open run", kind: "run" as const, url: first.run.url },
    ...(pullRequest
      ? [{ title: `Open PR ${pullRequest.id}`, kind: "pullRequest" as const, url: pullRequest.url }]
      : []),
  ];
}

/**
 * What to do with a fresh health: the incidents to announce (once each) and the notified keys to
 * keep. None when the branch is green or everything was announced.
 */
export function announcement(
  health: BranchHealth,
  notified: readonly string[],
): { incidents: BrokenPipeline[]; notified: string[] } | undefined {
  const incidents = newIncidents(health, notified);
  if (!incidents.length) return undefined;
  return { incidents, notified: rememberIncidents(notified, incidents, health.branch) };
}
