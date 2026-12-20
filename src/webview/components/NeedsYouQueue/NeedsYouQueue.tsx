import { AnimatePresence, motion } from "motion/react-sync";
import { Children, type ReactNode } from "react";
import type { MissingSource, NeedsYouVerb } from "../../protocol.ts";
import { FOLD } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./NeedsYouQueue.module.css";

// The Now tab's queue (010 story 2): one group per verb, in the order review, unblock, finish,
// ship, then the clean row; an empty state, and a line for each source that could not be read.

type QueueVerb = Exclude<NeedsYouVerb, "clean"> | "workingOn";

const VERBS: Record<QueueVerb, { label: string; icon: GlyphName }> = {
  review: { label: "To review", icon: "eye" },
  unblock: { label: "To unblock", icon: "alert" },
  finish: { label: "Ready to be completed", icon: "check" },
  ship: { label: "Ship", icon: "git-merge" },
  workingOn: { label: "Working on", icon: "git-branch" },
};

export const MISSING_TEXT: Record<MissingSource, string> = {
  reviews: "Couldn't load reviews",
  pullRequests: "Couldn't load your pull requests",
  branches: "Couldn't load branches",
};

export interface NeedsYouGroupProps {
  /** `workingOn` is the group under the queue (010 story 3): Normal cards with their track. */
  verb: QueueVerb;
  /** A quiet line after the verb: why these are here ("Nothing blocks"). */
  hint?: string;
  /** The compact cards of this verb (level 2). */
  children?: ReactNode;
}

export function NeedsYouGroup({ verb, hint, children }: NeedsYouGroupProps) {
  const { label, icon } = VERBS[verb];
  const count = Children.toArray(children).length;
  return (
    <motion.li
      {...FOLD}
      style={{ overflow: "hidden" }}
      className={s.group}
      data-verb={verb}
      role="treeitem"
      aria-level={1}
      aria-expanded
      tabIndex={-1}
      aria-label={`${label}, ${count}${hint ? `, ${hint}` : ""}`}
    >
      <div className={s.head}>
        <Glyph name={icon} size={12} className={s.verbIcon} />
        <span className={s.verb}>{label}</span>
        <span className={s.count}>{count}</span>
        {hint ? <span className={s.hint}>{hint}</span> : null}
        <span className={s.rule} />
      </div>
      <ul className={s.list} role="group">
        <AnimatePresence presenceAffectsLayout={false} initial={false}>
          {children}
        </AnimatePresence>
      </ul>
    </motion.li>
  );
}

export interface NeedsYouQueueProps {
  /** Sources that failed or are not known yet: a line each, never an empty state (FR-005). */
  missing?: MissingSource[];
  /** Reviews or pull requests not read yet: a quiet line, and no empty state. */
  loading?: boolean;
  /** Retry on a failed line: reads only that source again (019 FR-009). */
  onRetry?: (source: MissingSource) => void;
  /** Failed lines drawn without Retry (branches, when the PR list is the cause): nothing to read again. */
  noRetry?: MissingSource[];
  /** Sources being read again: their Retry is a turning glyph and "Retrying…". */
  retrying?: MissingSource[];
  /** NeedsYouGroup elements, then the CleanRow. */
  children?: ReactNode;
  /** The "Working on" group, under the queue and its empty state (010 story 3). */
  workingOn?: ReactNode;
}

export function NeedsYouQueue({
  missing = [],
  loading = false,
  onRetry,
  noRetry = [],
  retrying = [],
  children,
  workingOn,
}: NeedsYouQueueProps) {
  const empty = Children.toArray(children).length === 0;
  return (
    <div className={s.root}>
      {missing.length > 0 ? (
        <ul className={s.missing} aria-label="Not loaded">
          {missing.map((m) => (
            <li key={m} className={s.missingRow}>
              <Glyph name="alert-triangle" size={13} />
              <span className={s.missingText}>{MISSING_TEXT[m]}</span>
              {noRetry.includes(m) ? null : retrying.includes(m) ? (
                <span className={cx(s.retry, s.busy)} role="status" title="Retrying…">
                  <Glyph name="refresh" size={12} className={s.spin} />
                  <span className={s.busyWord}>Retrying…</span>
                </span>
              ) : onRetry ? (
                <span className={s.retry}>
                  <Button variant="link" compact onClick={() => onRetry(m)}>
                    Retry
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {loading ? (
        <div className={s.loading} role="status">
          <Glyph name="refresh" size={12} className={s.spin} />
          <span>Loading pull requests and reviews…</span>
        </div>
      ) : null}
      {empty && missing.length === 0 && !loading ? (
        <div className={s.empty} role="status">
          <span className={s.emptyIcon}>
            <Glyph name="check" size={16} />
          </span>
          <span className={s.emptyTitle}>Nothing needs you right now</span>
          <span className={s.emptyText}>
            Reviews, blocked pull requests and finished work show up here.
          </span>
        </div>
      ) : null}
      {empty ? null : (
        <ul className={cx(s.tree)} role="tree" aria-label="Needs you">
          <AnimatePresence presenceAffectsLayout={false} initial={false}>
            {children}
          </AnimatePresence>
        </ul>
      )}
      {workingOn ? (
        <ul className={cx(s.tree)} role="tree" aria-label="Working on" data-working-on="">
          <AnimatePresence presenceAffectsLayout={false} initial={false}>
            {workingOn}
          </AnimatePresence>
        </ul>
      ) : null}
    </div>
  );
}
