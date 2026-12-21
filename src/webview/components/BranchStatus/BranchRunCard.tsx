import {
  goingCardTexts,
  runTimes,
  runTimesLabel,
  waitingCardTexts,
  type BranchRunItem,
  type Clock,
  type GoingRun,
} from "../../../core/branches/branchStatus.ts";
import { Spinner } from "../Spinner/Spinner.tsx";
import { Glyph } from "../icons.tsx";
import { MergeBadges } from "../MergeBadges/MergeBadges.tsx";
import { RunTimeBar } from "../RunTimeBar/RunTimeBar.tsx";
import { cx } from "../cx.ts";
import { RunPerson } from "./RunPerson.tsx";
import s from "./BranchStatus.module.css";

export type BranchRunCardProps = {
  now: Date;
  clock: Clock;
  /** The time scale of the list. */
  scaleMs: number;
  repositoryId?: string;
  onOpen: (url: string) => void;
} & (
  | { variant: "going"; run: GoingRun }
  | { variant: "waiting"; run: BranchRunItem & { after?: number } }
);

/**
 * A run of the branch going now (its step, when it should end, waited vs ran with the usual time
 * left, its merges) or waiting (what for, the wait so far); click: opens it.
 */
export function BranchRunCard(props: BranchRunCardProps) {
  const { run, now, clock, scaleMs, repositoryId, onOpen } = props;
  const going = props.variant === "going";
  const texts = going ? goingCardTexts(props.run, now, clock) : waitingCardTexts(props.run, clock);
  const times = runTimes(run, now);
  return (
    <button /* style-ok: whole-card button */
      type="button"
      className={cx(s.card, !going && s.waiting)}
      title={`Open run ${String(run.id)} in Azure DevOps`}
      onClick={() => {
        onOpen(run.url);
      }}
    >
      <span className={s.cardTitle}>
        {going ? <Spinner size={12} /> : <Glyph name="clock" size={12} />}
        <span className={s.cardTitleText}>{texts.title}</span>
        {run.requestedBy && <RunPerson person={run.requestedBy} />}
      </span>
      <span className={s.cardDetail}>{texts.detail}</span>
      <RunTimeBar
        waitMs={times.waitMs}
        runMs={times.runMs}
        restMs={times.restMs}
        scaleMs={scaleMs}
        tone="blue"
        going={going}
        label={runTimesLabel(times)}
      />
      {texts.mergesLabel && (
        <span className={s.merges}>
          <span>{texts.mergesLabel}</span>
          <MergeBadges merges={texts.merges} {...(repositoryId ? { repositoryId } : {})} />
        </span>
      )}
    </button>
  );
}
