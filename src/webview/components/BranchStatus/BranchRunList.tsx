import type { CoverageThresholds } from "../../../core/cards/coverage.ts";
import {
  runDay,
  runTimes,
  timeScale,
  type BranchRunItem,
  type BranchStatusModel,
  type Clock,
} from "../../../core/branches/branchStatus.ts";
import { Button } from "../Button/Button.tsx";
import { BranchRunCard } from "./BranchRunCard.tsx";
import { BranchRunRow } from "./BranchRunRow.tsx";
import { dayOfWeek } from "./useNow.ts";
import s from "./BranchStatus.module.css";

export interface BranchRunListProps {
  status: BranchStatusModel;
  thresholds: CoverageThresholds;
  now: Date;
  clock: Clock;
  repositoryId?: string;
  onOpen: (url: string) => void;
}

/** The finished runs grouped by the day they finished, newest first. */
function byDay(
  runs: readonly BranchRunItem[],
  now: Date,
): { day: string; runs: BranchRunItem[] }[] {
  const days: { day: string; runs: BranchRunItem[] }[] = [];
  for (const run of runs) {
    const day = run.finishTime ? runDay(run.finishTime, now, dayOfWeek) : "";
    const last = days.at(-1);
    if (last?.day === day) {
      last.runs.push(run);
    } else {
      days.push({ day, runs: [run] });
    }
  }
  return days;
}

/** What the hatched and the coloured parts of the bars mean. */
function Legend() {
  return (
    <span className={s.legend} aria-hidden="true">
      <span>
        <span className={s.legendWait} />
        waited
      </span>
      <span>
        <span className={s.legendRun} />
        ran
      </span>
    </span>
  );
}

const Title = ({ text }: { text: string }) => <h3 className={s.sectionTitle}>{text}</h3>;

/** Every run of the branch: the one going now, the one waiting behind it, the last ones by day; one time scale for all. */
export function BranchRunList({
  status,
  thresholds,
  now,
  clock,
  repositoryId,
  onOpen,
}: BranchRunListProps) {
  const { going, waiting, history } = status;
  const sample = going ?? waiting ?? history.at(0);
  // The page of the pipeline's runs.
  const allRuns = sample?.url.replace(
    /\/results\?buildId=\d+.*$/,
    `?definitionId=${String(sample.definitionId)}`,
  );
  const scaleMs = timeScale(
    [going, waiting, ...history].flatMap((run) => (run ? [runTimes(run, now)] : [])),
  );
  const common = { now, clock, scaleMs, onOpen, ...(repositoryId ? { repositoryId } : {}) };
  return (
    <div className={s.list}>
      {going && (
        <>
          <Title text="Going now" />
          <BranchRunCard variant="going" run={going} {...common} />
        </>
      )}
      {waiting && (
        <>
          <Title text="Waiting" />
          <BranchRunCard variant="waiting" run={waiting} {...common} />
        </>
      )}
      <span className={s.lastRunsTitle}>
        <Title text="Last runs" />
        <Legend />
      </span>
      <div className={s.rows}>
        {byDay(history, now).map(({ day, runs }) => (
          <div key={day} className={s.dayRuns}>
            <span className={s.day}>{day}</span>
            {runs.map((run) => (
              <BranchRunRow key={run.id} run={run} thresholds={thresholds} {...common} />
            ))}
          </div>
        ))}
      </div>
      {allRuns && (
        <span className={s.allRuns}>
          <Button
            variant="link"
            compact
            onClick={() => {
              onOpen(allRuns);
            }}
          >
            All runs in Azure DevOps
          </Button>
        </span>
      )}
    </div>
  );
}
