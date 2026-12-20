import type { CoverageThresholds } from "../../../core/cards/coverage.ts";
import {
  coverageTooltip,
  runRowTexts,
  runTimes,
  runTimesLabel,
  type BranchRunItem,
  type Clock,
} from "../../../core/branches/branchStatus.ts";
import { coverageLevel } from "../../../core/cards/coverage.ts";
import { CoverageBadge } from "../CoverageBadge/CoverageBadge.tsx";
import { Glyph } from "../icons.tsx";
import { MergeBadges } from "../MergeBadges/MergeBadges.tsx";
import { RunTimeBar } from "../RunTimeBar/RunTimeBar.tsx";
import { cx } from "../cx.ts";
import { RunPerson } from "./RunPerson.tsx";
import { runTone } from "./runTones.ts";
import s from "./BranchStatus.module.css";

export interface BranchRunRowProps {
  run: BranchRunItem;
  thresholds: CoverageThresholds;
  now: Date;
  clock: Clock;
  /** The time scale of the list. */
  scaleMs: number;
  repositoryId?: string;
  onOpen: (url: string) => void;
}

/**
 * A finished run of the branch: green or red, how long, why it failed, its coverage, its merges
 * (RefBadges), who started it (Avatar), its waited vs ran bar on the scale of the list; click:
 * opens it.
 */
export function BranchRunRow({
  run,
  thresholds,
  now,
  clock,
  scaleMs,
  repositoryId,
  onOpen,
}: BranchRunRowProps) {
  const red = run.state === "failed" || run.state === "partial";
  const texts = runRowTexts(run, clock);
  const times = runTimes(run, now);
  return (
    <button /* style-ok: whole-card button */
      type="button"
      className={cx(s.row, red && s.red)}
      title={`Open run ${String(run.id)} in Azure DevOps`}
      onClick={() => {
        onOpen(run.url);
      }}
    >
      <span className={s.rowIcon} role="img" aria-label={red ? "Failed" : "Succeeded"}>
        <Glyph name={red ? "circle-x" : "check"} size={12} />
      </span>
      <span className={s.rowTitle}>{texts.title}</span>
      <span className={s.when}>{texts.when}</span>
      <span className={s.rowDetail}>
        <MergeBadges
          merges={texts.merges}
          more={texts.more}
          {...(repositoryId ? { repositoryId } : {})}
        />
        {run.requestedBy && <RunPerson person={run.requestedBy} />}
        {texts.note && <span>{texts.note}</span>}
      </span>
      {run.coverage && (
        <span className={s.rowCoverage}>
          <CoverageBadge
            percent={run.coverage.percent}
            level={coverageLevel(run.coverage.percent, thresholds)}
            tip={coverageTooltip(run.coverage)}
          />
        </span>
      )}
      <span className={s.rowBar}>
        <RunTimeBar
          waitMs={times.waitMs}
          runMs={times.runMs}
          scaleMs={scaleMs}
          tone={runTone(run.state)}
          label={runTimesLabel(times)}
        />
      </span>
    </button>
  );
}
