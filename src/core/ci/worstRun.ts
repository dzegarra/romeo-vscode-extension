/** The one CI run that stands for the others: the worst state first. Pure */
import type { RunModel, RunState } from "./pipelines";

/** Worst state first: the one run that matters most stands for the rest. Canceled runs say nothing useful */
const CI_PRECEDENCE: RunState[] = ["failed", "partial", "running", "queued", "succeeded"];

/** The state of the run that matters most; undefined when there is none (or all were canceled) */
export function worstRunState(runs: Pick<RunModel, "state">[]): RunState | undefined {
  return CI_PRECEDENCE.find((candidate) => runs.some((run) => run.state === candidate));
}
