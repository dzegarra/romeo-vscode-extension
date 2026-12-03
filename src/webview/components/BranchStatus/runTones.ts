import { runTimesLabel, type RunTimes } from "../../../core/branches/branchStatus.ts";
import type { RunState } from "../../../core/ci/pipelines.ts";
import type { RunColumn } from "../RunTimesChart/RunTimesChart.tsx";
import type { RunTimeTone } from "../RunTimeBar/RunTimeBar.tsx";

/** The colour of what a run did: green passed, red failed, amber partial, blue going or waiting. */
export function runTone(state: RunState): RunTimeTone {
  switch (state) {
    case "succeeded":
      return "green";
    case "failed":
      return "red";
    case "partial":
      return "amber";
    case "canceled":
    case "queued":
    case "running":
      return "blue";
  }
}

/** A column of the RunTimesChart. */
export const runColumn = (times: RunTimes): RunColumn => ({
  id: times.id,
  waitMs: times.waitMs,
  runMs: times.runMs,
  tone: runTone(times.state),
  label: `Run ${String(times.id)} · ${runTimesLabel(times)}`,
});
