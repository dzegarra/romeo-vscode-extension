// The area of a watched branch in the sidebar (OLD developStatus, for any branch): its state, the
// run going now, the run waiting behind it and the last runs, with the merges each one built. One
// area whose look follows the branch. Pure.
import {
  brokenSince,
  isRed,
  progressText,
  reasonWord,
  runTiming,
  usualDuration,
  type BranchHealth,
  type BrokenPipeline,
  type NewRun,
  type Run,
} from "./branchHealth";
import { mergesBetween, type BranchMerge } from "./branchMerges";
import {
  formatDuration,
  isActive,
  runLabel,
  runState,
  type CoverageSummary,
  type RunModel,
  type RunProgress,
  type RunState,
} from "../ci/pipelines";

export const FIXED_MS = 10 * 60 * 1000;
/** Finished runs listed when unfolded */
export const HISTORY_RUNS = 15;
/** A wait for an agent longer than this is said in the row of the run */
const LONG_WAIT_MS = 15 * 60 * 1000;

export type BranchTone = "broken" | "calm" | "fixed" | "mine" | "running";

/** Someone who started a run or merged the PR that broke the branch: an Avatar, the name in its tooltip */
export interface RunPerson {
  name: string;
  initials: string;
  /** Colour index of the Avatar (avatarColour) */
  colour: number;
  you: boolean;
}

/** A PR merged into the branch: a RefBadge, the user's in amber */
export interface MergeRef {
  id: number;
  mine: boolean;
}

/** Lines covered by a green run (Rule DEVELOP-6) */
export interface BranchCoverage {
  runId: number;
  pipeline: string;
  /** 0..100, one decimal */
  percent: number;
  covered: number;
  total: number;
  /** Points since the previous green run of the same pipeline that has coverage; undefined: none to compare with */
  delta?: number;
  previousRunId?: number;
}

/** A run of the base branch */
export interface BranchRunItem {
  id: number;
  url: string;
  pipeline: string;
  definitionId: number;
  state: RunState;
  queueTime?: string;
  startTime?: string;
  finishTime?: string;
  requestedBy?: RunPerson;
  /** Lines covered: green runs whose coverage Azure DevOps has */
  coverage?: BranchCoverage;
  /** Why a red run is red: "3 tests failed", "Failed at Run tests" */
  failure?: string;
  /** PRs merged since the previous run of the pipeline (what it builds), newest first; undefined: not known */
  merges?: number[];
  /** Those of the merges that are the user's */
  mine?: number[];
  /** The first green run after a red one: it fixed the branch */
  fixed?: boolean;
  /** Time it waited for an agent, when long */
  waitedMs?: number;
}

/** The run going now: a run and where it is */
export type GoingRun = BranchRunItem & Pick<NewRun, "progress" | "rerun" | "usualMs">;

/** What broke the branch: "Broken by [PR 13989] Modbus polling (avatar)" */
export interface BrokenBy {
  /** The words without the person: "Broken by PR 13989 Modbus polling", "First failed run: scheduled" */
  text: string;
  /** The PR named (its merge message, or the user's / the first of the merges built) */
  pullRequest?: MergeRef;
  /** Other merges built by the breaking run: "+n" */
  more: number;
  /** Title of the PR, from its merge message */
  title?: string;
  /** Who completed the PR or queued the run; not for the user's own PR */
  who?: RunPerson;
}

export interface BranchStatusModel {
  branch: string;
  tone: BranchTone;
  /** While broken: since when, what failed, what broke it */
  broken?: { since?: string; failure: string; by: BrokenBy };
  going?: GoingRun;
  /** Queued: it starts after the run going, or waits for an agent */
  waiting?: BranchRunItem & { after?: number };
  /** Finished runs, newest first */
  history: BranchRunItem[];
  /** Coverage of the newest green run that has one (Rule DEVELOP-6) */
  coverage?: BranchCoverage;
  /** The branch was read and has no run: only its head ("No runs yet"), calm, no chart nor line */
  empty?: boolean;
  /** Green again in the last FIXED_MS: the run that fixed it and how long the branch was red */
  fixed?: { runId: number; at: string; redMs: number };
}

export interface BranchStatusInput {
  branch: string;
  /** Runs of the branch, of the pipelines not ignored (any order) */
  runs: Run[];
  health: BranchHealth;
  /** Finished state of each build at the previous fetch: an active build that has one is a re-run (BASE-CI-1) */
  known: ReadonlyMap<number, RunState>;
  /** Runs with their failed tests or step (red runs), by id */
  details: ReadonlyMap<number, RunModel>;
  /** Step of the run going now (its timeline) */
  progress?: RunProgress;
  /** Merges of the branch, newest first; undefined: not read */
  merges?: readonly BranchMerge[];
  /** Coverage of the green runs listed, by build id */
  coverage?: ReadonlyMap<number, CoverageSummary>;
  /** Identity id of the user: their runs get their Avatar in amber */
  userId?: string;
  isMine: (pullRequestId: number) => boolean;
  now: Date;
}

const ms = (iso: string | undefined) => Date.parse(iso ?? "");

/** The merges a run builds: between the commit of the previous run of its pipeline and its own; else its merge message */
function mergesOf(
  build: Run,
  previous: Run | undefined,
  merges: readonly BranchMerge[] | undefined,
) {
  const between =
    merges && previous?.sourceVersion && build.sourceVersion
      ? mergesBetween(merges, previous.sourceVersion, build.sourceVersion)
      : undefined;
  if (between) {
    return between.map((merge) => merge.pullRequestId);
  }
  // The squash commit the run built, only when its message has the form "Merged PR n: ..." (FR-003)
  const single = build.sourceVersion
    ? merges?.find((merge) => merge.commit === build.sourceVersion)
    : undefined;
  return single === undefined ? undefined : [single.pullRequestId];
}

const shortPersonName = (name: string): string => name.replace(/\s+EXT$/i, "");

/** Up to two letters: first and last word ("Ana Perez" -> "AP"), one word: its first two letters */
export function personInitials(name: string): string {
  const words = shortPersonName(name).split(/\s+/).filter(Boolean);
  const first = words.at(0);
  const last = words.at(-1);
  if (!first || !last) return "?";
  return (
    words.length === 1 ? first.slice(0, 2) : `${first.charAt(0)}${last.charAt(0)}`
  ).toUpperCase();
}

/** The six colours of the avatar palette */
export const AVATAR_COLOURS = 6;

/** A stable index (0 to 5) for the avatar of a person, so a stylesheet picks the token */
export function avatarColour(name: string): number {
  let hash = 0;
  for (const letter of name) {
    hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  }
  return hash % AVATAR_COLOURS;
}

/** The Avatar of a person */
export function runPerson(name: string, you = false): RunPerson {
  return {
    name: shortPersonName(name),
    initials: personInitials(name),
    colour: avatarColour(name),
    you,
  };
}

const personOf = (build: Run, userId: string | undefined) =>
  build.requestedFor &&
  runPerson(
    build.requestedFor.displayName,
    userId !== undefined && build.requestedFor.id === userId,
  );

/** Bundles a build into a run of the area */
function toBranchRunItem(
  build: Run,
  input: BranchStatusInput,
  previous: Run | undefined,
): BranchRunItem {
  const state = runState(build);
  const details = input.details.get(build.id);
  const merges = mergesOf(build, previous, input.merges);
  const waited = ms(build.startTime) - ms(build.queueTime);
  return {
    id: build.id,
    url: build.webUrl,
    pipeline: build.pipeline.name,
    definitionId: build.pipeline.id,
    state,
    queueTime: build.queueTime,
    startTime: build.startTime,
    finishTime: build.finishTime,
    requestedBy: personOf(build, input.userId),
    failure: isRed(state) && details ? runLabel(details, input.now).text : undefined,
    merges,
    mine: merges?.filter((id) => input.isMine(id)),
    waitedMs: waited > LONG_WAIT_MS ? waited : undefined,
  };
}

/** "Broken by PR 13989 Modbus polling" + Ana / "Broken by your PR 13989" / "Broken by PR 13989 +3" / the first run */
function brokenBy(
  pipeline: BrokenPipeline,
  batch: number[] | undefined,
  isMine: (id: number) => boolean,
  who: RunPerson | undefined,
): BrokenBy & { mine: boolean } {
  const { brokenBy: breaking } = pipeline;
  if (breaking.pullRequestId !== undefined) {
    const id = breaking.pullRequestId;
    const title = breaking.message ? ` ${breaking.message}` : "";
    return isMine(id)
      ? {
          text: `Broken by your PR ${String(id)}${title}`,
          pullRequest: { id, mine: true },
          more: 0,
          title: breaking.message,
          mine: true,
        }
      : {
          text: `Broken by PR ${String(id)}${title}`,
          pullRequest: { id, mine: false },
          more: 0,
          title: breaking.message,
          who,
          mine: false,
        };
  }
  const [head] = batch ?? [];
  if (batch && head !== undefined) {
    // The user's merge first: "Broken by your PR 51 +1"
    const mine = batch.find((id) => isMine(id));
    const more = batch.length - 1;
    const others = more ? ` +${String(more)}` : "";
    return mine === undefined
      ? {
          text: `Broken by PR ${String(head)}${others}`,
          pullRequest: { id: head, mine: false },
          more,
          who,
          mine: false,
        }
      : {
          text: `Broken by your PR ${String(mine)}${others}`,
          pullRequest: { id: mine, mine: true },
          more,
          mine: true,
        };
  }
  const commit = breaking.message ? `, commit "${breaking.message}"` : "";
  return {
    text: `First failed run: ${reasonWord(breaking.reason)}${commit}`,
    more: 0,
    who,
    mine: false,
  };
}

/** Who completed the PR (or queued the run) that broke a pipeline: from its build when known, else by name */
function whoBroke(pipeline: BrokenPipeline, breaker: Run | undefined, userId: string | undefined) {
  if (breaker) {
    return personOf(breaker, userId);
  }
  const name = pipeline.brokenBy.requestedFor;
  return name ? runPerson(name) : undefined;
}

/** Coverage of a green run, and its change since the previous green run of its pipeline that has coverage */
function coverageOf(
  build: Run,
  older: readonly Run[],
  coverage: ReadonlyMap<number, CoverageSummary> | undefined,
): BranchCoverage | undefined {
  const own = runState(build) === "succeeded" ? coverage?.get(build.id) : undefined;
  if (!own) {
    return undefined;
  }
  const previous = older.find(
    (other) =>
      other.pipeline.id === build.pipeline.id &&
      runState(other) === "succeeded" &&
      coverage?.has(other.id),
  );
  const before = previous && coverage?.get(previous.id);
  const delta = before ? Math.round((own.percent - before.percent) * 10) / 10 : undefined;
  return {
    runId: build.id,
    pipeline: build.pipeline.name,
    percent: own.percent,
    covered: own.covered,
    total: own.total,
    delta,
    previousRunId: previous?.id,
  };
}

// Rules DEVELOP-1, DEVELOP-2, DEVELOP-6
/** The model of the branch area */
export function branchStatus(input: BranchStatusInput): BranchStatusModel {
  const { runs: builds, health, now } = input;
  // Oldest first by queue time: the previous run of a pipeline is the one queued before it
  const queued = [...builds].sort((a, b) => (a.queueTime ?? "").localeCompare(b.queueTime ?? ""));
  const previousOf = (build: Run) =>
    queued
      .slice(0, queued.indexOf(build))
      .filter((other) => other.pipeline.id === build.pipeline.id && other.sourceVersion)
      .at(-1);
  const run = (build: Run) => toBranchRunItem(build, input, previousOf(build));

  const finished = builds
    .filter((build) => {
      const state = runState(build);
      return !isActive(state) && state !== "canceled" && build.finishTime;
    })
    .sort((a, b) => (b.finishTime ?? "").localeCompare(a.finishTime ?? ""));
  const history = finished.slice(0, HISTORY_RUNS).map((build, index) => {
    const older = finished
      .slice(index + 1)
      .find((other) => other.pipeline.id === build.pipeline.id);
    const fixed = runState(build) === "succeeded" && older !== undefined && isRed(runState(older));
    return {
      ...run(build),
      fixed: fixed || undefined,
      coverage: coverageOf(build, finished.slice(index + 1), input.coverage),
    };
  });
  const coverage = history.find((listed) => listed.coverage)?.coverage;

  // Newest first
  const active = queued.filter((build) => isActive(runState(build))).reverse();
  const goingBuild = active.find((build) => runState(build) === "running");
  const waitingBuild = active.find((build) => runState(build) === "queued");
  const goingNew = health.broken.find(
    (pipeline) => pipeline.newRun?.runId === goingBuild?.id,
  )?.newRun;
  const going: GoingRun | undefined = goingBuild && {
    ...run(goingBuild),
    rerun: input.known.has(goingBuild.id),
    usualMs:
      goingNew?.usualMs ??
      usualDuration(
        finished.filter((build) => build.pipeline.id === goingBuild.pipeline.id),
        runState,
      ),
    progress: input.progress,
  };
  const waiting = waitingBuild && { ...run(waitingBuild), after: going?.id };

  const [first] = health.broken;
  if (first) {
    const breaker = builds.find((build) => build.id === first.brokenBy.runId);
    const batch = breaker && mergesOf(breaker, previousOf(breaker), input.merges);
    const by = health.broken.map((pipeline) =>
      brokenBy(
        pipeline,
        pipeline === first ? batch : undefined,
        input.isMine,
        whoBroke(pipeline, pipeline === first ? breaker : undefined, input.userId),
      ),
    );
    const { mine: _mine, ...firstBy } = by[0] as BrokenBy & { mine: boolean };
    const more = health.broken.length > 1 ? ` · +${String(health.broken.length - 1)} more` : "";
    return {
      branch: input.branch,
      tone: by.some(({ mine }) => mine) ? "mine" : "broken",
      broken: {
        since: brokenSince(health),
        failure: `${first.pipeline} · ${runLabel(first.run, now).text}${more}`,
        by: firstBy,
      },
      going,
      waiting,
      history,
      coverage,
    };
  }
  const last = history.at(0);
  const fixedAt = last?.fixed ? ms(last.finishTime) : Number.NaN;
  if (last && now.getTime() - fixedAt < FIXED_MS) {
    // The red streak it ended: since its first failure
    const ofPipeline = finished.slice(1).filter((build) => build.pipeline.name === last.pipeline);
    const end = ofPipeline.findIndex((build) => !isRed(runState(build)));
    const redSince = ms((end === -1 ? ofPipeline : ofPipeline.slice(0, end)).at(-1)?.finishTime);
    return {
      branch: input.branch,
      tone: "fixed",
      going,
      waiting,
      history,
      coverage,
      fixed: {
        runId: last.id,
        at: last.finishTime ?? "",
        redMs: Number.isNaN(redSince) ? 0 : fixedAt - redSince,
      },
    };
  }
  return {
    branch: input.branch,
    tone: going || waiting ? "running" : "calm",
    ...(builds.length === 0 ? { empty: true } : {}),
    going,
    waiting,
    history,
    coverage,
  };
}

/* ---------- Texts (the webview writes the times in its locale and moves them with a timer) ---------- */

/** Writes a time ("16:32") */
export type Clock = (iso: string) => string;

/** The merges of a run as RefBadges: all of them, or the user's (else the newest) and "+n"; none when not known */
export function mergeRefs(run: BranchRunItem, all: boolean): { refs: MergeRef[]; more: number } {
  const merges = run.merges ?? [];
  const ref = (id: number): MergeRef => ({ id, mine: run.mine?.includes(id) ?? false });
  if (all || merges.length < 2) {
    return { refs: merges.map(ref), more: 0 };
  }
  const first = merges.find((id) => run.mine?.includes(id)) ?? merges[0];
  return { refs: first === undefined ? [] : [ref(first)], more: merges.length - 1 };
}

/** "At Run tests · step 20 of 43", "Waiting for an agent", "Running" */
function stepText(run: GoingRun): string {
  if (run.progress?.waiting) {
    return "Waiting for an agent";
  }
  const step = progressText(run.progress);
  return step ? `At ${step}` : "Running";
}

/** When the run going should end: "ends ≈ 16:32", "longer than usual (~40m)"; undefined without an estimate */
function endText(run: GoingRun, now: Date, clock: Clock): string | undefined {
  const timing = runTiming(run, now);
  if (!timing) {
    return undefined;
  }
  return timing.late
    ? `longer than usual (~${formatDuration(timing.usualMs)})`
    : `ends ≈ ${clock(timing.end)}`;
}

/** Elapsed share of the usual duration of the run going (0..100); undefined: no bar */
export function goingPercent(run: GoingRun | undefined, now: Date): number | undefined {
  return run ? runTiming(run, now)?.percent : undefined;
}

export interface BranchTexts {
  /** "✓ green", "⟳ running", "✗ broken · 1h 16m", "✓ green again" */
  state: string;
  /** The run going (or waiting, or the run that fixed it), in one line */
  run?: string;
  /** The last line: the last run and what is going */
  line: string;
}

// Rule DEVELOP-3
/** The texts of the folded area */
export function branchTexts(model: BranchStatusModel, now: Date, clock: Clock): BranchTexts {
  const { going, waiting, fixed } = model;
  const last = model.history.at(0);
  const red = model.tone === "broken" || model.tone === "mine";
  let state = "✓ green";
  if (model.empty) {
    state = "No runs yet";
  } else if (red) {
    const since = ms(model.broken?.since);
    state = Number.isNaN(since)
      ? "✗ broken"
      : `✗ broken · ${formatDuration(now.getTime() - since)}`;
  } else if (model.tone === "fixed") {
    state = "✓ green again";
  } else if (model.tone === "running") {
    state = going ? "⟳ running" : "◷ queued";
  }
  let run: string | undefined;
  if (model.tone === "fixed" && fixed) {
    run = `Fixed by run ${String(fixed.runId)} at ${clock(fixed.at)}${
      fixed.redMs > 0 ? `, after ${formatDuration(fixed.redMs)} red` : ""
    }`;
  } else if (going) {
    const what = going.rerun ? "Failed jobs re-running" : `Run ${String(going.id)}`;
    // "Run 6 at Run tests · step 20 of 43", "Run 6 waiting for an agent", "Run 6 running"
    const step = going.progress || !going.rerun ? stepText(going) : "";
    const phrase = step ? `${what} ${step.charAt(0).toLowerCase()}${step.slice(1)}` : what;
    run = [phrase, endText(going, now, clock)].filter(Boolean).join(" · ");
  } else if (waiting) {
    run = `Run ${String(waiting.id)} queued${waiting.queueTime ? ` since ${clock(waiting.queueTime)}` : ""}`;
  }
  let line = "No run yet";
  if (last) {
    const mark = isRed(last.state) ? "✗" : "✓";
    const when = last.finishTime ? clock(last.finishTime) : "";
    if (red) {
      const goingText = going ? "1 going" : "nothing going";
      line = [`Last run ${mark} ${when}`, goingText, waiting && "1 waiting"]
        .filter(Boolean)
        .join(" · ");
    } else if (model.tone === "running") {
      line = [`Last run ${mark} ${when}`, going && waiting && "+1 waiting"]
        .filter(Boolean)
        .join(" · ");
    } else {
      const took =
        last.startTime && last.finishTime
          ? formatDuration(ms(last.finishTime) - ms(last.startTime))
          : "";
      line = [`Last run ${String(last.id)}`, when, took].filter(Boolean).join(" · ");
    }
  }
  return { state, run, line };
}

export interface RunCardTexts {
  title: string;
  detail: string;
  /** "Builds 3 merges:" before the RefBadges of the merges; undefined: none known */
  mergesLabel?: string;
  merges: MergeRef[];
}

const mergesCount = (count: number) => (count === 1 ? "1 merge" : `${String(count)} merges`);

// Rule DEVELOP-4
/** The card of the run going now */
export function goingCardTexts(run: GoingRun, now: Date, clock: Clock): RunCardTexts {
  const title = run.rerun
    ? `Failed jobs re-running · run ${String(run.id)}`
    : [`Run ${String(run.id)}`, run.startTime && `since ${clock(run.startTime)}`]
        .filter(Boolean)
        .join(" · ");
  const { refs } = mergeRefs(run, true);
  return {
    title,
    detail: [stepText(run), endText(run, now, clock)].filter(Boolean).join(" · "),
    mergesLabel: refs.length ? `Builds ${mergesCount(refs.length)}:` : undefined,
    merges: refs,
  };
}

/** The card of the run waiting */
export function waitingCardTexts(
  run: BranchRunItem & { after?: number },
  clock: Clock,
): RunCardTexts {
  const { refs } = mergeRefs(run, true);
  return {
    title: [`Run ${String(run.id)}`, run.queueTime && `queued ${clock(run.queueTime)}`]
      .filter(Boolean)
      .join(" · "),
    detail:
      run.after === undefined ? "Waiting for an agent" : `Starts after run ${String(run.after)}`,
    mergesLabel: refs.length ? `${mergesCount(refs.length)}:` : undefined,
    merges: refs,
  };
}

export interface RunRowTexts {
  /** "73833 · 37m · failed at Run tests" */
  title: string;
  /** The user's merge, else the newest */
  merges: MergeRef[];
  /** The other merges: "+n" */
  more: number;
  /** "waited 2h 14m for an agent" */
  note?: string;
  /** "14:09" */
  when: string;
}

/** A finished run in the list */
export function runRowTexts(run: BranchRunItem, clock: Clock): RunRowTexts {
  const took =
    run.startTime && run.finishTime
      ? formatDuration(ms(run.finishTime) - ms(run.startTime))
      : undefined;
  let outcome: string | undefined;
  if (isRed(run.state)) {
    outcome = run.failure ? run.failure.charAt(0).toLowerCase() + run.failure.slice(1) : "failed";
  } else if (run.fixed) {
    outcome = "green again";
  }
  const { refs, more } = mergeRefs(run, false);
  return {
    title: [String(run.id), took, outcome].filter(Boolean).join(" · "),
    merges: refs,
    more,
    note: run.waitedMs ? `waited ${formatDuration(run.waitedMs)} for an agent` : undefined,
    when: run.finishTime ? clock(run.finishTime) : "",
  };
}

/** "Lines covered by run 73866 of User-Interface-PR-Pipeline: 28,408 of 43,277 · +0.3 points since run 73825" */
export function coverageTooltip(coverage: BranchCoverage): string {
  const counts = `${coverage.covered.toLocaleString("en-US")} of ${coverage.total.toLocaleString("en-US")}`;
  const change =
    coverage.delta === undefined || coverage.previousRunId === undefined
      ? ""
      : ` · ${coverage.delta >= 0 ? "+" : ""}${coverage.delta.toFixed(1)} points since run ${String(
          coverage.previousRunId,
        )}`;
  return `Lines covered by run ${String(coverage.runId)} of ${coverage.pipeline}: ${counts}${change}`;
}

/* ---------- Waited vs ran (Rule DEVELOP-7) ---------- */

/** How long a run waited for an agent and ran; for the run going, the usual time left */
export interface RunTimes {
  id: number;
  state: RunState;
  waitMs: number;
  runMs: number;
  /** Usual time left of the run going (0 past it or without estimate) */
  restMs: number;
}

/** Waited: queued to started (or now). Ran: started to finished (or now); it still holds the waits of later jobs */
export function runTimes(
  run: BranchRunItem & { usualMs?: number; rerun?: boolean },
  now: Date,
): RunTimes {
  const queue = ms(run.queueTime);
  const start = ms(run.startTime);
  const end = Number.isNaN(ms(run.finishTime)) ? now.getTime() : ms(run.finishTime);
  const waitMs = Number.isNaN(queue)
    ? 0
    : Math.max(0, (Number.isNaN(start) ? now.getTime() : start) - queue);
  const runMs = Number.isNaN(start) ? 0 : Math.max(0, end - start);
  const timing = run.usualMs
    ? runTiming({ ...run, rerun: run.rerun ?? false, usualMs: run.usualMs }, now)
    : undefined;
  return {
    id: run.id,
    state: run.state,
    waitMs,
    runMs,
    restMs: timing && !timing.late ? Math.max(0, timing.usualMs - runMs) : 0,
  };
}

/** The runs of the folded chart: the finished ones listed then the run going, oldest first */
export function chartRuns(
  model: Pick<BranchStatusModel, "going" | "history">,
  now: Date,
): RunTimes[] {
  const finished = [...model.history].reverse().map((run) => runTimes(run, now));
  return model.going ? [...finished, runTimes(model.going, now)] : finished;
}

/** One time scale for the bars of a view: twice the median run (wait + run + time left); at least a minute */
export function timeScale(runs: readonly RunTimes[]): number {
  const totals = runs.map((run) => run.waitMs + run.runMs + run.restMs).sort((a, b) => a - b);
  const median = totals.at(Math.floor(totals.length / 2)) ?? 0;
  return Math.max(60 * 1000, median * 2);
}

/** "Waited 12m for an agent · ran 49m", "running for 21m · about 19m left" */
export function runTimesLabel(times: RunTimes): string {
  const going = times.state === "running";
  const waiting = times.state === "queued";
  return [
    times.waitMs >= 60 * 1000
      ? `Waited ${formatDuration(times.waitMs)} for an agent`
      : "No wait for an agent",
    !waiting && `${going ? "running for" : "ran"} ${formatDuration(times.runMs)}`,
    times.restMs > 0 && `about ${formatDuration(times.restMs)} left`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Today", "Yesterday", "Fri 30 Oct": the day a run finished, to group the list */
export function runDay(iso: string, now: Date, format: (date: Date) => string): string {
  const day = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(now) - day(new Date(iso))) / (24 * 60 * 60 * 1000));
  if (days === 0) {
    return "Today";
  }
  return days === 1 ? "Yesterday" : format(new Date(iso));
}
