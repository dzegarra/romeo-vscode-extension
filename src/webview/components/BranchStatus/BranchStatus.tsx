import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import {
  branchTexts,
  chartRuns,
  coverageTooltip,
  goingPercent,
  timeScale,
  type BranchStatusModel,
} from "../../../core/branches/branchStatus.ts";
import { coverageLevel, type CoverageThresholds } from "../../../core/cards/coverage.ts";
import { Button } from "../Button/Button.tsx";
import { CoverageBadge } from "../CoverageBadge/CoverageBadge.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import { Glyph } from "../icons.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { RunTimesChart } from "../RunTimesChart/RunTimesChart.tsx";
import { cx } from "../cx.ts";
import { BranchRunList } from "./BranchRunList.tsx";
import { RunPerson } from "./RunPerson.tsx";
import { runColumn } from "./runTones.ts";
import { timeOfDay, useNow } from "./useNow.ts";
import s from "./BranchStatus.module.css";

export interface BranchStatusProps {
  status: BranchStatusModel;
  /** Levels of the coverage (`romeo-azdo.coverage.*`). */
  thresholds: CoverageThresholds;
  /** Every run is shown. */
  open: boolean;
  onToggle: () => void;
  /** Opens a run (or the runs) in Azure DevOps. */
  onOpen: (url: string) => void;
  /** Makes the badges of pull requests right-click targets. */
  repositoryId?: string;
  /** The time to draw (stories); default: the clock, moved every 30 s. */
  now?: Date;
}

/** "Broken by [PR 13989] Modbus polling (avatar)", or the words when no PR is known. */
function BrokenBy({
  by,
  repositoryId,
}: {
  by: NonNullable<BranchStatusModel["broken"]>["by"];
  repositoryId?: string;
}) {
  const { pullRequest } = by;
  return (
    <span className={s.by}>
      {pullRequest ? (
        <>
          <span>Broken by</span>
          <RefBadge
            kind="pr"
            state="merged"
            id={pullRequest.id}
            size="sm"
            title={pullRequest.mine ? "Your pull request" : undefined}
            {...(pullRequest.mine ? { needsYou: "Yours" } : {})}
            {...(repositoryId
              ? { menu: { key: `${repositoryId}/${String(pullRequest.id)}` } }
              : {})}
          />
          {by.more > 0 && <span>+{by.more}</span>}
          {by.title && <span className={s.byTitle}>{by.title}</span>}
        </>
      ) : (
        <span className={s.byTitle}>{by.text}</span>
      )}
      {by.who && <RunPerson person={by.who} role="Merged or queued by" />}
    </span>
  );
}

/**
 * The area of a watched branch: same layout in every state, only its look changes (calm, running,
 * broken, broken by your merge, fixed). Its history is a RunTimesChart (result and waited vs ran of
 * each run) with the coverage; its last line unfolds every run.
 */
export function BranchStatus({
  status,
  thresholds,
  open,
  onToggle,
  onOpen,
  repositoryId,
  now: given,
}: BranchStatusProps) {
  const ticking = useNow();
  const still = useReducedMotion();
  const now = given ?? ticking;
  const texts = branchTexts(status, now, timeOfDay);
  const red = status.tone === "broken" || status.tone === "mine";
  // While unfolded the run going is in the list.
  const percent = open ? undefined : goingPercent(status.going, now);
  const runs = chartRuns(status, now);
  return (
    <section
      className={cx(s.branchStatus, s[status.tone], status.empty && s.empty, open && s.open)}
      role={red ? "alert" : "status"}
      aria-label={status.branch}
    >
      <span className={s.head}>
        <span className={s.branch}>{status.branch}</span>
        <span className={s.state}>{texts.state}</span>
      </span>
      {status.empty
        ? null
        : status.broken && (
            <>
              <span className={s.failure}>{status.broken.failure}</span>
              <BrokenBy by={status.broken.by} {...(repositoryId ? { repositoryId } : {})} />
            </>
          )}
      {!status.empty && texts.run && !(open && status.tone !== "fixed") && (
        <span className={s.run}>
          {status.going && status.tone !== "fixed" ? (
            <Spinner size={12} />
          ) : (
            <Glyph name={status.tone === "fixed" ? "check" : "refresh"} size={12} />
          )}
          {texts.run}
        </span>
      )}
      {!status.empty && percent !== undefined && (
        <span
          className={s.progress}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          aria-label={`${String(Math.round(percent))}% of the usual duration`}
        >
          <span className={s.fill} style={{ width: `${String(Math.round(percent))}%` }} />
        </span>
      )}
      {!status.empty && (runs.length > 0 || status.coverage) && (
        <span className={s.history}>
          <RunTimesChart
            runs={runs.map(runColumn)}
            scaleMs={timeScale(runs)}
            label={`Last ${String(runs.length)} runs of ${status.branch}: time waiting for an agent and running`}
          />
          {status.coverage && (
            <CoverageBadge
              percent={status.coverage.percent}
              level={coverageLevel(status.coverage.percent, thresholds)}
              tip={coverageTooltip(status.coverage)}
              labelled
              strong
            />
          )}
        </span>
      )}
      {!status.empty && (
        <Button
          variant="raw"
          block
          folds={open ? "open" : "closed"}
          title={open ? `Hide the runs of ${status.branch}` : `Show every run of ${status.branch}`}
          onClick={onToggle}
        >
          <span className={s.toggle}>
            <span className={s.toggleText}>{open ? "Hide the runs" : texts.line}</span>
            <span className={s.chevron}>
              <Glyph name="chevron-right" size={12} />
            </span>
          </span>
        </Button>
      )}
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {open && !status.empty && (
          <motion.div
            key="runs"
            className={s.fold}
            initial={still ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={still ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
            transition={{ duration: still ? 0 : 0.2, ease: "easeOut" }}
          >
            <BranchRunList
              status={status}
              thresholds={thresholds}
              now={now}
              clock={timeOfDay}
              onOpen={onOpen}
              {...(repositoryId ? { repositoryId } : {})}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
