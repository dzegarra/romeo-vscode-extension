import { useEffect, useState, type ReactNode } from "react";
import { voteWords } from "../../../core/cards/pullRequestCard.ts";
import type { CardDensity, CardReviewer, CardTeam } from "../../../core/cards/models.ts";
import type { PullRequestCardModel as CoreCard } from "../../../core/cards/models.ts";
import type { RunFoot } from "../../../core/ci/runFoot.ts";
import type { EventNote, PrPhasesModel, PullRequestTone } from "../../protocol.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { CoverageBadge } from "../CoverageBadge/CoverageBadge.tsx";
import { cx } from "../cx.ts";
import { MissingLinkedHover, MoreLinkedHover, type MoreEntry } from "../Popover/LinkedHover.tsx";
import { WorkItemHover } from "../Popover/WorkItemHover.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";
import { MiniTrack } from "../MiniTrack/MiniTrack.tsx";
import { TrackBars } from "../TrackBars/TrackBars.tsx";
import { PhaseTimeline, PhaseTimelineSkeleton } from "../PhaseTimeline/PhaseTimeline.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { SnoozedChip } from "../SnoozedChip/SnoozedChip.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import type { StateInfo, TypeInfo } from "../types.ts";
import { WorkCard } from "../WorkCard/WorkCard.tsx";
import { HereMark } from "../WorkItemCard/HereMark.tsx";
import { compactDot, noteLines, splitNotes, type NoteLine } from "./eventNotes.ts";
import { openFor } from "./openFor.ts";
import s from "./PullRequestCard.module.css";

/** The work item a pull request is linked to, as the page holds it (the card draws less when it is not). */
export interface LinkedWorkItem {
  id: number;
  title: string;
  type: TypeInfo;
  state: StateInfo;
  team?: CardTeam;
}

/** A linked work item the page does not hold (yet): still read, the read failed, or it is out of reach. */
export interface LinkedMissing {
  id: number;
  missing: "reading" | "failed" | "unavailable";
}

/** One of the work items a pull request links to, in the PR's order. */
export type LinkedEntry = LinkedWorkItem | LinkedMissing;

const isMissing = (l: LinkedEntry): l is LinkedMissing => "missing" in l;

/** Where a write of the card is: busy from the confirmation, then done, refused or failed (`message` says why). */
export interface PrWriteState {
  action: "restartMerge" | "retarget";
  state: "busy" | "done" | "refused" | "failed";
  message?: string;
}

export interface PullRequestCardProps {
  /** What the card says: the same model in every view (018 FR-005). */
  card: CoreCard;
  /** 024 PRCARD-8: the CI run going; drawn in the last row instead of the failure, tests and coverage. */
  runFoot?: RunFoot;
  /** 008's status text: "Changes requested", "CI failed", "Ready to complete"... */
  statusLabel: string;
  /** 008's status id: a running CI check (`ci` while in flight) has no glyph; other pending states have the clock. */
  statusId?: string;
  /** 008's reading of the status: the glyph and colour of the status line. */
  tone: PullRequestTone;
  /** Auto-complete is set (008 FR-004: the menu offers to cancel it). */
  autoComplete?: boolean;
  /** CI failed (008 FR-005: the menu offers the reason). */
  ciFailed?: boolean;
  /** 020 FR-001: what still stops the merge ("Answer User 2's feedback · Fix the build"); absent: nothing known to (never drawn compact). */
  next?: string;
  /** 020 FR-006: the review clock of a required review: the share of the review time used and when it is due. */
  clock?: { pct: number; tone: "fresh" | "soon" | "overdue"; at: string; short?: string };
  /** 020 US4: notes of a review card; absent: none or unknown. */
  reviewNotes?: {
    completes?: true;
    myComments?: { open: number };
    autoComplete?: true;
  };
  /** 052 FR-014: what changed since the card baseline, then the waiting states; `dismissible` false under `nextRead` (no control). */
  events?: { notes: EventNote[]; dismissible: boolean };
  /** 052 FR-002: the dismiss control of the notes box. */
  onDismissEvents?: () => void;
  /** 020 US4: the work items whose acceptance criteria to verify, as ID badges that open Details. */
  verify?: readonly LinkedEntry[];
  /** 020 US5: the phases of a merged PR (bands, marks, total): drawn instead of the stations. */
  phases?: PrPhasesModel;
  /** A merged PR whose phases are not read yet: a skeleton instead of the stations. */
  phasesPending?: boolean;
  /** A merged card without phases was unfolded: the page asks for them (they cost requests). */
  onReadPhases?: () => void;
  /** 020 FR-002: commits of the target the branch lacks; draws the Restart merge note. */
  behind?: { count: number; target: string };
  /** 020 FR-003: the target is gone or was merged by a completed PR; draws the Retarget note. */
  retarget?: { kind: "merged" | "gone"; target: string; byPr?: number; base: string };
  /** 020 US2: where the last Restart merge or Retarget of this PR is (page state, not the model's). */
  write?: PrWriteState;
  onRestartMerge?: () => void;
  onRetarget?: () => void;
  /** 025 US4: a warning's "Add label": asks the host, which asks the user first. */
  onAddLabel?: (label: string) => void;
  /** Review cards: the author pushed after my -5 vote (009 scenario 4). */
  updatedSinceVote?: boolean;
  /** The history of reviews: my vote, said after the fact ("You approved"). */
  vote?: { label: string; kind: "approve" | "wait" | "reject" };
  /** Every work item the pull request links to, in its order (the head draws two, "+N" lists the rest). */
  linked: readonly LinkedEntry[];
  /** The id badges and the "+N" rows open the Details panel. */
  onOpenDetails?: (id: number) => void;
  /** The hover card of a missing item opened: the page asks the host to read it once. */
  onReadLinked?: (id: number) => void;
  /** Draws the hover card of this linked item, or the "+N" list (`"more"`), open (stories, canvas). */
  linkedOpen?: number | "more";
  density?: CardDensity;
  level?: number;
  selected?: boolean;
  /** Keyboard focus and hover looks (stories, canvas). */
  focused?: boolean;
  hovered?: boolean;
  /** Draws the ring of this reviewer (by index) as on hover (stories, canvas). */
  ringHover?: number;
  onOpen?: () => void;
  onCopyLink?: () => void;
}

const VOTE_GLYPH: Record<NonNullable<PullRequestCardProps["vote"]>["kind"], GlyphName> = {
  approve: "check",
  wait: "alert",
  reject: "x",
};

/**
 * What the right-click menu needs to offer only what applies (008 FR-004): `data-pr-*` flags,
 * read by `markMenuTargets`. "ready" is the tone of a pull request nothing blocks.
 */
const flags = (p: PullRequestCardProps) => ({
  "data-pr-open": p.tone !== "done" ? "1" : "0",
  "data-pr-draft": p.card.draft ? "1" : "0",
  "data-pr-mine": p.card.role === "mine" ? "1" : "0",
  "data-pr-ready": p.tone === "ready" ? "1" : "0",
  "data-pr-auto": p.autoComplete ? "1" : "0",
  "data-pr-ci-failed": p.ciFailed ? "1" : "0",
  // A review card (someone else's, with its role or my vote): Review and Vote apply (009).
  "data-pr-review":
    p.card.role !== "mine" && p.tone !== "done" && !p.card.draft && !p.card.merged ? "1" : "0",
});

export const commentsText = (n: number): string => `${n} open comment${n === 1 ? "" : "s"}`;

/** One reviewer in a ring: colour is the vote, solid is required, dashed optional; the tip says both. */
function Ring({ r, hover, pr }: { r: CardReviewer; hover: boolean; pr: number }) {
  return (
    <span
      className={cx(s.ring, s[r.vote], !r.required && s.optional, hover && s.ringHover)}
      tabIndex={-1}
      role="img"
      aria-label={r.tip}
      data-reviewer=""
      data-vote={r.vote}
      data-required={r.required ? "1" : "0"}
    >
      <Avatar
        size="xs"
        name={r.name}
        card={{
          pr,
          reviewer: {
            vote: r.vote,
            required: r.required,
            text: `${voteWords(r.vote, r.you)} · ${r.required ? "required" : "optional"}`,
          },
        }}
        {...(r.person ? { person: r.person } : {})}
      />
    </span>
  );
}

function StatusLine({ p }: { p: PullRequestCardProps }) {
  // Merged: where it is on the track says nothing new; how it got there (the phases) does.
  if (p.card.merged && p.phases) return <PhaseTimeline phases={p.phases} />;
  if (p.card.merged && p.phasesPending) return <PhaseTimelineSkeleton />;
  return (
    <div className={cx(s.line, s.status)} title={p.statusLabel}>
      <TrackBars stations={p.card.stations} label={`Track of ${p.card.id}`} names="short" />
    </div>
  );
}

/** The review clock (020 FR-006): the review time used as a bar (blue, amber when due soon, red when overdue); its time is in the head. */
function Clock({ p }: { p: PullRequestCardProps }) {
  const c = p.clock;
  if (!c) return null;
  const pct = Math.min(100, Math.max(0, Math.round(c.pct)));
  return (
    <div
      className={cx(s.line, s.clock, s[`clock_${c.tone}`])}
      role="img"
      aria-label={`${c.at} · ${pct}% of the review time used`}
      title={`${c.at} · ${pct}% of the review time used`}
      data-clock={c.tone}
    >
      <span className={s.bar}>
        <span className={s.barFill} style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

/** The time left or overdue, in the head's first row (021 FR-009), in the colour of the clock. */
function ClockTime({ p, compact }: { p: PullRequestCardProps; compact?: boolean }) {
  const c = p.clock;
  if (!c) return null;
  return (
    <span
      className={cx(s.clockText, s[`clock_${c.tone}`], s.nowrap, compact && s.compactWhen)}
      title={c.at}
      data-clock-time={c.tone}
    >
      {compact ? (c.short ?? c.at) : c.at}
    </span>
  );
}

/** A pull request of another repository than the one open: its name (021 FR-006). */
function repoTip(repo: string): string {
  return `In the repository ${repo}, not the one open in VS Code`;
}

function RepoChip({ repo }: { repo: string }) {
  return (
    <span className={s.repo} role="img" aria-label={repoTip(repo)} title={repoTip(repo)}>
      <Glyph name="folder-git" size={10} />
      <span className={s.clip}>{repo}</span>
    </span>
  );
}

/** The tests of the last finished run: the number that passed, its tip says how many (as the old card). */
function TestsSummary({ tests }: { tests: NonNullable<CoreCard["tests"]> }) {
  const tip = `${tests.passed} test${tests.passed === 1 ? "" : "s"} passed${tests.failed > 0 ? `, ${tests.failed} failed` : ""}`;
  return (
    <span className={s.tests} role="img" aria-label={tip} title={tip} data-tests="">
      <Glyph name="flask" size={11} />
      {tests.passed}
    </span>
  );
}

// Rule PRCARD-8
/** The CI run going: the share of the usual duration used (a bar), then the step and the time left */
function CiRun({ ci }: { ci: NonNullable<RunFoot["ci"]> }) {
  return (
    <span
      className={cx(s.ci, ci.state === "queued" && s.ciQueued, ci.late && s.ciLate)}
      role="status"
      title={ci.tip}
      data-ci={ci.state}
    >
      {ci.pct !== undefined ? (
        <span
          className={s.ciBar}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(ci.pct)}
          aria-label={ci.tip}
        >
          <span className={s.ciFill} style={{ width: `${String(Math.round(ci.pct))}%` }} />
        </span>
      ) : null}
      <span className={s.ciText} title={ci.text}>
        {ci.text}
      </span>
    </span>
  );
}

/** The last row (021 FR-006, FR-007): what made the last run fail, or its tests and coverage; the size at the right. Nothing known: no row. */
function Foot({ p }: { p: PullRequestCardProps }) {
  const { size } = p.card;
  const sizeCaution = p.card.cautions?.find((c) => c.kind === "size");
  const ci = p.runFoot?.ci;
  // A run going says more than the last one's result (PRCARD-8)
  const { failure, tests, coverage } = ci ? ({} as Partial<CoreCard>) : p.card;
  if (!ci && !failure && !tests && !coverage && !size) return null;
  return (
    <div className={cx(s.line, s.soft, s.foot)} data-foot="">
      <span className={s.footLeft}>
        {ci ? <CiRun ci={ci} /> : null}
        {failure ? (
          <span className={s.failure} title={failure.tip} data-failure="">
            <Glyph name="circle-x" size={12} />
            <span className={s.failureText}>{failure.text}</span>
          </span>
        ) : null}
        {tests ? <TestsSummary tests={tests} /> : null}
        {coverage ? (
          <CoverageBadge
            percent={coverage.pct}
            level={coverage.level}
            tip={`${Math.floor(coverage.pct)}% of the lines covered`}
          />
        ) : null}
      </span>
      {size ? (
        <span
          className={cx(s.size, s.nowrap, sizeCaution && s.caution)}
          title={sizeCaution?.text}
          {...(sizeCaution ? { tabIndex: 0, "aria-label": sizeCaution.text } : {})}
          data-size=""
          {...(sizeCaution ? { "data-caution": "size" } : {})}
        >
          {size.files}
          {size.capped ? "+" : ""} files
        </span>
      ) : null}
    </div>
  );
}

/** Review notes (020 US4), after the clock: completes, my open comments, auto-complete, items to verify. */
function ReviewNotes({ p }: { p: PullRequestCardProps }) {
  const n = p.reviewNotes;
  const verify = p.verify ?? [];
  if (p.card.role !== "review" || (!n && verify.length === 0)) return null;
  const c = n?.myComments;
  return (
    <>
      {n?.completes ? (
        <span className={cx(s.line, s.reviewNote, s.reviewNoteStrong)} data-review-note="completes">
          <span className={cx(s.noteIcon, s.noteOk)}>
            <Glyph name="circle-check" size={11} />
          </span>
          <span className={s.noteText}>Your approval completes it</span>
        </span>
      ) : null}
      {c && c.open > 0 ? (
        <span className={cx(s.line, s.reviewNote)} data-review-note="comments">
          <span className={s.noteIcon}>
            <Glyph name="comment" size={11} />
          </span>
          <span className={s.noteText}>
            {c.open === 1
              ? "1 of your comments is still open"
              : `${c.open} of your comments are still open`}
          </span>
        </span>
      ) : null}
      {n?.autoComplete ? (
        <span className={cx(s.line, s.reviewNote)} data-review-note="auto">
          <span className={cx(s.noteIcon, s.noteWarn)}>
            <Glyph name="git-merge" size={11} />
          </span>
          <span className={s.noteText}>
            Auto-complete is set: your approval may merge it right away
          </span>
        </span>
      ) : null}
      {verify.length > 0 ? (
        <span className={cx(s.line, s.reviewNote, s.verify)} data-review-note="verify">
          <span className={s.noteIcon}>
            <Glyph name="list-checks" size={11} />
          </span>
          <span>Verify the acceptance criteria of</span>
          {verify.map((l) => (
            <LinkedBadge key={l.id} p={p} l={l} />
          ))}
        </span>
      ) : null}
    </>
  );
}

/** 025: the team rules and branch policy a PR of mine breaks, errors in red, warnings in amber (as the work item card's alerts). */
function Warnings({ p }: { p: PullRequestCardProps }) {
  const list = p.card.role === "mine" ? (p.card.warnings ?? []) : [];
  return (
    <>
      {list.map((w) => (
        <span
          key={`${w.concern}:${w.text}`}
          className={cx(s.line, s.warning, w.severity === "error" && s.warningError)}
          title={w.text}
          data-warning={w.severity}
          data-concern={w.concern}
        >
          <span className={s.noteIcon}>
            <Glyph name={w.severity === "error" ? "circle-x" : "alert-triangle"} size={11} />
          </span>
          <span className={cx(s.grow, s.clip)}>{w.text}</span>
          {w.action?.addLabel !== undefined && p.onAddLabel ? (
            <span className={s.warningAction} title={`Add the label "${w.action.addLabel}"`}>
              <Button variant="link" onClick={() => p.onAddLabel?.(w.action!.addLabel)}>
                Add label
              </Button>
            </span>
          ) : null}
        </span>
      ))}
    </>
  );
}

/** 025: the rules a PR under review breaks, one line each, worded for a reviewer. */
function ReviewerNote({ p }: { p: PullRequestCardProps }) {
  const lines = p.card.role === "mine" ? [] : (p.card.reviewerNote ?? []);
  return (
    <>
      {lines.map((text) => (
        <span key={text} className={cx(s.line, s.reviewNote, s.warning)} data-review-note="rule">
          <span className={s.noteIcon}>
            <Glyph name="alert-triangle" size={11} />
          </span>
          <span className={s.noteText}>{text}</span>
        </span>
      ))}
    </>
  );
}

/** One line of the events (052 board): a glyph, the words; the glyph is blue unless the note has a colour of its own. */
function EventLine({ line, kind }: { line: NoteLine; kind: "new" | "waiting" }) {
  return (
    <span
      className={cx(
        s.eventLine,
        kind === "waiting" && s.eventWait,
        line.tone && s[`tone_${line.tone}`],
      )}
      {...(line.title ? { title: line.title } : {})}
      data-event=""
    >
      <span className={s.eventIcon}>
        <Glyph name={line.glyph} size={11} />
      </span>
      <span className={s.noteText}>{line.text}</span>
    </span>
  );
}

/** What changed (052 FR-003, FR-004): one tinted box with a dismiss control at its top right (absent under `nextRead`). */
function EventBox({ p }: { p: PullRequestCardProps }) {
  const { fresh } = splitNotes(p.events?.notes ?? []);
  if (fresh.length === 0) return null;
  const dismissible = p.events?.dismissible !== false;
  return (
    <div className={cx(s.events, !dismissible && s.eventsFixed)} data-events="">
      {dismissible ? (
        <span
          className={s.dismiss}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          data-dismiss-events=""
        >
          <Button
            variant="icon"
            compact
            icon="x"
            label="Dismiss events: mark these as seen"
            tabIndex={-1}
            onClick={() => p.onDismissEvents?.()}
          />
        </span>
      ) : null}
      {fresh.flatMap(noteLines).map((l, i) => (
        <EventLine key={`${l.text}:${i}`} line={l} kind="new" />
      ))}
    </div>
  );
}

/** The waiting states: plain lines outside the box, never dismissed; "for your feedback" is amber. */
function WaitingNote({ p }: { p: PullRequestCardProps }) {
  const { waiting } = splitNotes(p.events?.notes ?? []);
  return (
    <>
      {waiting.flatMap((w) =>
        noteLines(w).map((l) => <EventLine key={w.kind} line={l} kind="waiting" />),
      )}
    </>
  );
}

function Notes({ p }: { p: PullRequestCardProps }) {
  const n = p.card.unresolvedComments;
  return (
    <>
      {n ? (
        <span className={cx(s.line, s.note)} data-notes="comments">
          <span className={s.noteIcon}>
            <Glyph name="comment" size={11} />
          </span>
          <span className={cx(s.grow, s.clip)}>{commentsText(n)}</span>
        </span>
      ) : null}
      {p.updatedSinceVote && !p.events?.notes.some((e) => e.kind === "newCommits") ? (
        <span className={cx(s.line, s.updated)}>
          <span className={s.noteIcon}>
            <Glyph name="refresh" size={11} />
          </span>
          <span className={cx(s.grow, s.clip)}>Updated since your vote</span>
        </span>
      ) : null}
    </>
  );
}

/**
 * One fixable note (020 FR-002, FR-003): a sunken box above Next, its button under the text. While the
 * write runs the button becomes the busy text; a refusal or failure says why and keeps the button.
 * `done` changes nothing here: the note goes when the host's next state no longer carries it.
 */
function FixNote({
  kind,
  icon,
  tone,
  text,
  button,
  busyText,
  write,
  onPress,
}: {
  kind: "retarget";
  icon: GlyphName;
  tone: string;
  text: ReactNode;
  button: string;
  busyText: string;
  write: PrWriteState | undefined;
  onPress?: (() => void) | undefined;
}) {
  const own = write && write.action === "retarget";
  const busy = own && write.state === "busy";
  const failed = own && (write.state === "refused" || write.state === "failed");
  return (
    <div className={s.fix} data-fix={kind} {...(busy ? { "data-busy": "" } : {})}>
      <div className={s.fixText}>
        <span className={cx(s.fixIcon, tone)}>
          <Glyph name={icon} size={11} />
        </span>
        <span>{text}</span>
      </div>
      {failed ? (
        <div className={s.fixText} role="alert">
          <span className={cx(s.fixIcon, s.fixFailed)}>
            <Glyph name="circle-x" size={11} />
          </span>
          <span>{write.message ?? "It did not work. Try again."}</span>
        </div>
      ) : null}
      <div className={s.fixButton}>
        {busy ? (
          <span className={s.busy} role="status">
            <span className={s.spin}>
              <Glyph name="refresh" size={12} />
            </span>
            <span>{busyText}</span>
          </span>
        ) : (
          <Button variant="secondary" compact onClick={onPress}>
            {button}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Behind (021 FR-011): one line, its explanation a native tooltip, Restart merge a small link. */
function BehindNote({
  p,
  behind,
}: {
  p: PullRequestCardProps;
  behind: { count: number; target: string };
}) {
  const own = p.write?.action === "restartMerge" ? p.write : undefined;
  const busy = own?.state === "busy";
  const failed = own && (own.state === "refused" || own.state === "failed");
  return (
    <div className={s.behind} data-fix="behind" {...(busy ? { "data-busy": "" } : {})}>
      <div className={cx(s.line, s.behindLine)}>
        <span className={cx(s.fixIcon, s.fixLink)}>
          <Glyph name="git-merge" size={11} />
        </span>
        <span
          className={cx(s.grow, s.clip)}
          title="Conflicts only show after a new merge"
          data-behind-text=""
        >
          {behind.count} commit{behind.count === 1 ? "" : "s"} behind{" "}
          <b className={s.bold}>{behind.target}</b>
        </span>
        {busy ? (
          <span className={s.busy} role="status">
            <span className={s.spin}>
              <Glyph name="refresh" size={12} />
            </span>
            <span>Restarting the merge…</span>
          </span>
        ) : (
          <Button variant="link" onClick={p.onRestartMerge}>
            Restart merge
          </Button>
        )}
      </div>
      {failed ? (
        <div className={s.fixText} role="alert">
          <span className={cx(s.fixIcon, s.fixFailed)}>
            <Glyph name="circle-x" size={11} />
          </span>
          <span>{own.message ?? "It did not work. Try again."}</span>
        </div>
      ) : null}
    </div>
  );
}

function FixNotes({ p }: { p: PullRequestCardProps }) {
  const { behind, retarget } = p;
  return (
    <>
      {behind ? <BehindNote p={p} behind={behind} /> : null}
      {retarget ? (
        <FixNote
          kind="retarget"
          icon="alert-triangle"
          tone={s.fixWarn!}
          text={
            <>
              Its target <b className={s.bold}>{retarget.target}</b>{" "}
              {retarget.kind === "gone"
                ? "no longer exists"
                : `was merged${retarget.byPr === undefined ? "" : ` by PR ${retarget.byPr}`}`}
            </>
          }
          button={`Retarget to ${retarget.base}`}
          busyText={`Retargeting to ${retarget.base}…`}
          write={p.write}
          onPress={p.onRetarget}
        />
      ) : null}
    </>
  );
}

/** Next (020 FR-001): under the status; amber when the move is yours. */
function NextLine({ p }: { p: PullRequestCardProps }) {
  if (!p.next) return null;
  return (
    <div className={cx(s.line, s.next)} data-next="">
      <span className={s.nextLabel}>Next</span>
      <span className={cx(s.nextText, p.tone === "yourMove" && s.nextYours)}>{p.next}</span>
    </div>
  );
}

function Author({ p }: { p: PullRequestCardProps }) {
  const a = p.card.author;
  const mine = p.card.role === "mine";
  return (
    <span title={`Author: ${mine ? "You" : (a?.name ?? "Someone")}`} className={s.author}>
      <Avatar
        size="xs"
        name={mine ? "You" : (a?.name ?? "Someone")}
        {...(a?.person ? { person: a.person } : {})}
      />
    </span>
  );
}

/** The age (mine), your role (a review) or your vote (reviewed), then every reviewer in a ring. */
function PeopleLine({ p }: { p: PullRequestCardProps }) {
  const ageCaution = p.card.cautions?.find((c) => c.kind === "age");
  const { card } = p;
  const left =
    card.role === "review" ? (
      <span className={cx(s.nowrap, card.required ? s.req : s.muted)}>
        {card.required ? "Required" : "Optional"}
      </span>
    ) : card.role === "reviewed" ? (
      p.vote ? (
        <span className={s.vote} data-vote={p.vote.kind}>
          <Glyph name={VOTE_GLYPH[p.vote.kind]} size={11} />
          {p.vote.label}
        </span>
      ) : null
    ) : card.age ? (
      <span
        className={cx(s.nowrap, ageCaution ? s.caution : s.muted)}
        title={ageCaution?.text ?? openFor(card.openedAt)}
        data-age=""
        {...(ageCaution ? { tabIndex: 0, "aria-label": ageCaution.text } : {})}
        {...(ageCaution ? { "data-caution": "age" } : {})}
      >
        {card.age}
      </span>
    ) : null;
  const none = card.role === "mine" && card.reviewers.length === 0 && !card.merged;
  if (!left && card.reviewers.length === 0 && !none) return null;
  return (
    <div className={cx(s.line, s.soft, s.people)}>
      {left}
      {card.reviewers.length > 0 ? (
        <span className={s.rings} data-reviewers="">
          {card.reviewers.map((r, i) => (
            <Ring key={`${r.name}:${i}`} r={r} hover={p.ringHover === i} pr={card.id} />
          ))}
        </span>
      ) : none ? (
        <span className={cx(s.rings, s.muted)}>no reviewers yet</span>
      ) : null}
    </div>
  );
}

const NEUTRAL: TypeInfo = { name: "Work item", color: "var(--fg-muted)", icon: "" };

/** One linked item's ID badge in its hover card (the same card, delay and focus as on a work item card). */
function LinkedBadge({ p, l }: { p: PullRequestCardProps; l: LinkedEntry }) {
  const open = p.onOpenDetails ? { onClick: () => p.onOpenDetails?.(l.id) } : {};
  if (isMissing(l))
    return (
      <MissingLinkedHover
        id={l.id}
        status={l.missing}
        {...(p.linkedOpen === l.id ? { open: true } : {})}
        {...(p.onReadLinked ? { onRead: p.onReadLinked } : {})}
      >
        <RefBadge kind="item" id={l.id} type={NEUTRAL} size="sm" tabIndex={-1} {...open} />
      </MissingLinkedHover>
    );
  return (
    <WorkItemHover
      id={l.id}
      type={l.type}
      state={l.state}
      title={l.title}
      {...(p.linkedOpen === l.id ? { open: true } : {})}
      {...(l.team ? { team: l.team } : {})}
      {...(p.onOpenDetails ? { onOpen: p.onOpenDetails } : {})}
    >
      <RefBadge
        kind="item"
        id={l.id}
        type={l.type}
        category={l.state.category}
        stateName={l.state.name}
        title={l.title}
        size="sm"
        tabIndex={-1}
        {...open}
      />
    </WorkItemHover>
  );
}

/** "+N": the items past the first two; a pill that opens their list. */
function MorePill({ p, more }: { p: PullRequestCardProps; more: readonly LinkedEntry[] }) {
  const [open, setOpen] = useState(false);
  const rows: MoreEntry[] = more.map((l) =>
    isMissing(l) ? l : { id: l.id, title: l.title, type: l.type, state: l.state },
  );
  return (
    <MoreLinkedHover
      items={rows}
      onOpenChange={setOpen}
      {...(p.linkedOpen === "more" ? { open: true } : {})}
      {...(p.onOpenDetails ? { onOpen: p.onOpenDetails } : {})}
    >
      <button /* style-ok: whole-card button */
        type="button"
        tabIndex={-1}
        className={cx(s.more, open && s.moreOpen)}
        aria-label={`${more.length} more linked work items`}
        onClick={(e) => e.stopPropagation()}
      >
        +{more.length}
      </button>
    </MoreLinkedHover>
  );
}

function PrChip({ p }: { p: PullRequestCardProps }) {
  return (
    <RefBadge
      kind="prChip"
      id={p.card.id}
      chip={p.card.chip}
      size="sm"
      {...(p.onOpen ? { onClick: p.onOpen, tabIndex: -1 as const } : {})}
    />
  );
}

function NormalFace({ p }: { p: PullRequestCardProps }) {
  // Unfolded (this face mounts) and merged without its phases: ask for them once per unfold.
  const askPhases = p.card.merged && !p.phases ? p.onReadPhases : undefined;
  const wantsPhases = askPhases !== undefined;
  useEffect(() => {
    if (wantsPhases) askPhases?.();
    // Only when the need appears: a new callback on each draw is not a new need.
  }, [wantsPhases]);
  const { card, linked } = p;
  const first = linked[0];
  const team = first && !isMissing(first) ? first.team : undefined;
  return (
    <>
      <div className={cx(s.line, s.head)} data-card-head="">
        <PrChip p={p} />
        {linked.slice(0, 2).map((l) => (
          <LinkedBadge key={l.id} p={p} l={l} />
        ))}
        {linked.length > 2 ? <MorePill p={p} more={linked.slice(2)} /> : null}
        {team ? (
          <TeamBadge
            name={team.name}
            initials={team.initials}
            colour={team.colour}
            {...(team.override ? { override: team.override } : {})}
            size="sm"
          />
        ) : null}
        <Author p={p} />
        {card.repo ? <RepoChip repo={card.repo} /> : null}
        {card.hereKind || card.merged || p.clock ? (
          <span className={s.headRight}>
            <ClockTime p={p} />
            {card.hereKind ? <HereMark kind={card.hereKind} /> : null}
            {card.merged ? <span className={s.muted}>Done</span> : null}
          </span>
        ) : null}
      </div>
      <span className={s.title} title={card.title}>
        {card.title}
      </span>
      <PeopleLine p={p} />
      <StatusLine p={p} />
      <Warnings p={p} />
      <ReviewerNote p={p} />
      {card.snoozed?.length ? (
        <SnoozedChip snoozed={card.snoozed} noun="team rule warnings" />
      ) : null}
      <Clock p={p} />
      <Foot p={p} />
      {card.role === "mine" ? null : (
        <>
          <WaitingNote p={p} />
          <EventBox p={p} />
        </>
      )}
      <ReviewNotes p={p} />
      <Notes p={p} />
      <FixNotes p={p} />
      <NextLine p={p} />
      {card.role === "mine" ? (
        <>
          <EventBox p={p} />
          <WaitingNote p={p} />
        </>
      ) : null}
    </>
  );
}

/** Compact (021 FR-010): chip, title, foreign-repository icon, time left; the small strip, tests, warning and info icons. */
function CompactFace({ p }: { p: PullRequestCardProps }) {
  const { card } = p;
  const n = card.unresolvedComments;
  const dot = compactDot(p.events?.notes);
  const warn = [
    card.failure ? card.failure.text : "",
    p.behind
      ? `${p.behind.count} commit${p.behind.count === 1 ? "" : "s"} behind ${p.behind.target}`
      : "",
    p.retarget ? `Its target ${p.retarget.target} is gone or merged` : "",
  ].filter(Boolean);
  return (
    <>
      <div className={cx(s.line, s.compactHead)} data-card-head="">
        <PrChip p={p} />
        <span className={cx(s.grow, s.clip)} title={card.title}>
          {card.title}
        </span>
        {card.repo ? (
          <span
            className={s.signal}
            role="img"
            aria-label={repoTip(card.repo)}
            title={repoTip(card.repo)}
            data-repo-icon=""
          >
            <Glyph name="folder-git" size={11} />
          </span>
        ) : null}
        <ClockTime p={p} compact />
        {dot ? (
          <span
            className={cx(s.dot, dot.tone === "waiting" && s.dotWaiting)}
            role="img"
            aria-label={dot.tip}
            title={dot.tip}
            data-event-dot={dot.tone}
          />
        ) : null}
      </div>
      <div className={cx(s.line, s.compactSignals)}>
        <MiniTrack stations={card.stations} />
        {card.tests ? <TestsSummary tests={card.tests} /> : null}
        <span className={s.signals}>
          {warn.length > 0 ? (
            <span className={cx(s.signal, s.signalWarn)} title={warn.join("\n")} data-signal="warn">
              <Glyph name="alert-triangle" size={11} />
            </span>
          ) : null}
          {n ? (
            <span className={s.signal} title={commentsText(n)} data-signal="info">
              <Glyph name="comment" size={11} />
            </span>
          ) : null}
        </span>
      </div>
    </>
  );
}

/** The accessible name: the number, title, author, status, role or vote, comments and every reviewer. */
function labelOf(p: PullRequestCardProps): string {
  const { card } = p;
  const who = card.role !== "mine" && card.author ? `by ${card.author.name}, ` : "";
  const role = card.role === "review" ? (card.required ? ", required" : ", optional") : "";
  const voted = p.vote ? `, ${p.vote.label.toLowerCase()}` : "";
  const updated = p.updatedSinceVote ? ", updated since your vote" : "";
  const notes = card.unresolvedComments ? `, ${commentsText(card.unresolvedComments)}` : "";
  const due = p.clock ? `, ${p.clock.at}` : "";
  const rn = p.reviewNotes;
  const noteWords = [
    rn?.completes ? "your approval completes it" : "",
    rn?.myComments?.open ? `${rn.myComments.open} of your comments still open` : "",
    rn?.autoComplete ? "auto-complete is set" : "",
    p.verify?.length ? `verify ${p.verify.map((l) => l.id).join(", ")}` : "",
  ].filter(Boolean);
  const review = card.role === "review" && noteWords.length ? `, ${noteWords.join(", ")}` : "";
  const next = p.next ? `, next: ${p.next}` : "";
  const events = p.events?.notes.length
    ? `, ${p.events.notes
        .flatMap(noteLines)
        .map((l) => l.text)
        .join(", ")}`
    : "";
  const reviewers = card.reviewers.length
    ? `, reviewers: ${card.reviewers.map((r) => r.tip).join(", ")}`
    : "";
  return `Pull request ${card.id}, ${card.title}, ${who}${p.statusLabel}${role}${voted}${updated}${due}${review}${notes}${events}${next}${reviewers}`;
}

/**
 * A pull request as a card, drawn from the shared model (018 FR-005). The shell (tone, frame, density
 * morph) is WorkCard; the parts are RefBadge, TeamBadge, Avatar, MiniTrack and the reviewers' rings. The
 * root carries the right-click target (`data-pr-key` and the `data-pr-*` flags, 017).
 */
export function PullRequestCard(p: PullRequestCardProps) {
  const { card, density = "normal" } = p;
  const items = card.workItems;
  return (
    <WorkCard
      as="li"
      card={card}
      density={density}
      clickable
      className={cx(s.root, p.focused && s.focused, p.hovered && s.hovered)}
      selected={p.selected ?? false}
      label={labelOf(p)}
      rootProps={{
        tabIndex: -1,
        "aria-level": p.level ?? 2,
        "aria-selected": p.selected ?? false,
        "data-pr": card.id,
        "data-pr-key": card.key,
        "data-pr-items": items.length > 0 ? items.join(",") : undefined,
        ...flags(p),
        "data-density": density,
      }}
    >
      {density === "compact" ? <CompactFace p={p} /> : <NormalFace p={p} />}
    </WorkCard>
  );
}
