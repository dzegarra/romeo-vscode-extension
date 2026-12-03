import type { CoverageThresholds } from "../core/cards/coverage";
import { coverageLevel } from "../core/cards/coverage";
import { currentStreak, isNewBest, type CoverageResult } from "../core/ci/coverageRecords";
import {
  finishedRunMessage,
  finishedRunSubject,
  type LinkedWorkItem,
} from "../core/ci/finishedRunMessage";
import { testsUrl } from "../core/ci/pipelines";
import type { FinishedRun } from "../core/ci/runsPolling";
import type { CoverageRecordsStore } from "./coverageRecordsStore";

// One notification per finished CI run (024 US2): result, tests, coverage, PR, work items, why it
// failed, a personal best and the streak of PRs at the coverage target. The run id is written to
// `globalState` BEFORE the message is shown, so a second window skips it (SC-003). Coverage records
// are kept even when the notification is off. No "vscode" import: the host gives the UI.

/** `globalState` key of the run ids already announced. */
export const NOTIFIED_RUNS_KEY = "romeo-azdo.ci.notifiedRuns";
const MAX_NOTIFIED = 300;

export interface RunNotificationsDeps {
  state: {
    get<T>(key: string, fallback: T): T;
    update(key: string, value: unknown): Thenable<void>;
  };
  /** `ci.notifyOnFinish` */
  enabled: () => boolean;
  records: Pick<CoverageRecordsStore, "observe">;
  /** Records scope ("org/project"); undefined: no records. */
  scope: () => string | undefined;
  /** The PR was made by the user: only those count for the records. */
  isMine: (pullRequestId: number) => boolean;
  title: (pullRequestId: number) => string | undefined;
  workItems: (pullRequestId: number) => readonly LinkedWorkItem[];
  thresholds: () => CoverageThresholds;
  ui: {
    show: (text: string, warning: boolean, buttons: string[]) => Thenable<string | undefined>;
    open: (url: string) => Thenable<unknown> | void;
  };
}

export class RunNotifications {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: RunNotificationsDeps) {}

  /** Finished runs, one after the other (two never race on the keys). */
  handle(list: readonly FinishedRun[]): Promise<void> {
    this.queue = this.queue.then(async () => {
      for (const finished of list) {
        try {
          await this.one(finished);
        } catch {
          // A failed record or message must not stop the others
        }
      }
    });
    return this.queue;
  }

  private async one(finished: FinishedRun): Promise<void> {
    const { run } = finished;
    const d = this.deps;
    const thresholds = d.thresholds();
    const own = finished.kind === "pullRequest" && d.isMine(finished.pullRequestId);
    let newBest = false;
    let streak: number | undefined;
    const scope = d.scope();
    if (own && scope && run.state === "succeeded" && run.coverage) {
      const result: CoverageResult = {
        pullRequestId: finished.pullRequestId,
        runId: run.id,
        percent: run.coverage.percent,
      };
      const { records } = await d.records.observe(scope, [result]);
      newBest = isNewBest(records, run.id);
      if (thresholds.target !== undefined) streak = currentStreak(records, thresholds.target);
    }
    if (!d.enabled()) return;
    const seen = d.state.get<number[]>(NOTIFIED_RUNS_KEY, []);
    if (seen.includes(run.id)) return;
    await d.state.update(NOTIFIED_RUNS_KEY, [...seen, run.id].slice(-MAX_NOTIFIED));
    const pullRequestId = finished.kind === "branch" ? undefined : finished.pullRequestId;
    const { text, warning, hasFailedTests } = finishedRunMessage(run, {
      subject: finishedRunSubject(
        finished,
        pullRequestId === undefined ? undefined : d.title(pullRequestId),
      ),
      workItems: pullRequestId === undefined ? [] : d.workItems(pullRequestId),
      newBest,
      ...(streak !== undefined ? { streak } : {}),
      ...(thresholds.target !== undefined ? { target: thresholds.target } : {}),
      excellent: !!run.coverage && coverageLevel(run.coverage.percent, thresholds) === "excellent",
    });
    // Shown without waiting: the notification stays until the user answers
    void d.ui
      .show(text, warning, hasFailedTests ? ["Open run", "Show Tests"] : ["Open run"])
      .then((picked) => {
        if (picked) void d.ui.open(picked === "Show Tests" ? testsUrl(run.url) : run.url);
      });
  }
}
