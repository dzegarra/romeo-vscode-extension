import type { PersonKey } from "../../../core/avatars/descriptor";
import { AnimatePresence, motion } from "motion/react";
import type { PointerEvent } from "react";
import { FOLD } from "../../motion.tsx";
import type { PullRequestTone } from "../../protocol.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import { RefBadge, type RefBadgeProps } from "../RefBadge/RefBadge.tsx";
import s from "./PullRequestCard.module.css";

export interface PullRequestCardProps {
  id: number;
  /** `<repoId>/<id>`, written as `data-pr-key` for the page (menus, keyboard). */
  pullRequestKey?: string;
  repoName: string;
  title: string;
  /** 008's status text: "Changes requested", "CI failed", "Ready to complete"… */
  statusLabel: string;
  tone: PullRequestTone;
  mine: boolean;
  /** Shown on someone else's pull request (a review). */
  author?: string;
  /** The author's photo key (016). */
  personKey?: PersonKey;
  isDraft: boolean;
  completed: boolean;
  /** Auto-complete is set (008 FR-004: the menu offers to cancel it). */
  autoComplete?: boolean;
  /** CI failed (008 FR-005: the menu offers the reason). */
  ciFailed?: boolean;
  /** Review cards: required or optional reviewer. */
  required?: boolean;
  /** Review cards: working days since publication. */
  waitedDays?: number;
  overdue?: boolean;
  /** Review cards: the author pushed after my -5 vote (009 scenario 4). */
  updatedSinceVote?: boolean;
  /** The history of reviews: my vote, said after the fact ("You approved"). */
  vote?: { label: string; kind: "approve" | "wait" | "reject" };
  workItemIds?: number[];
  /** `compact`: the title line and one line of signals (010 FR-013). */
  density?: "normal" | "compact";
  level?: number;
  selected?: boolean;
  focused?: boolean;
  hovered?: boolean;
  onOpen?: () => void;
  onCopyLink?: () => void;
}

const MAX_ITEMS = 2;

function refState(
  p: Pick<PullRequestCardProps, "isDraft" | "completed" | "tone">,
): Extract<RefBadgeProps, { kind: "pr" }>["state"] {
  if (p.completed) return "merged";
  if (p.tone === "done") return "abandoned";
  return p.isDraft ? "draft" : "active";
}

/**
 * What the right-click menu needs to offer only what applies (008 FR-004): `data-pr-*` flags,
 * read by `markMenuTargets`. "ready" is the tone of a pull request nothing blocks.
 */
const flags = (p: PullRequestCardProps) => ({
  "data-pr-open": p.tone !== "done" ? "1" : "0",
  "data-pr-draft": p.isDraft ? "1" : "0",
  "data-pr-mine": p.mine ? "1" : "0",
  "data-pr-ready": p.tone === "ready" ? "1" : "0",
  "data-pr-auto": p.autoComplete ? "1" : "0",
  "data-pr-ci-failed": p.ciFailed ? "1" : "0",
  // A review card (someone else's, with its role or my vote): Review and Vote apply (009).
  "data-pr-review":
    !p.mine && p.tone !== "done" && !p.isDraft && (p.required !== undefined || p.vote !== undefined)
      ? "1"
      : "0",
});

const VOTE_GLYPH: Record<NonNullable<PullRequestCardProps["vote"]>["kind"], GlyphName> = {
  approve: "check",
  wait: "alert",
  reject: "x",
};

export const waitedText = (days: number): string =>
  days === 0 ? "Published today" : days === 1 ? "Waiting 1 day" : `Waiting ${days} days`;

export function PullRequestCard(p: PullRequestCardProps) {
  const compact = p.density === "compact";
  const review = !p.mine;
  const items = p.workItemIds ?? [];
  const level = p.level ?? 2;

  const spotlight = (e: PointerEvent<HTMLLIElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--sx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--sy", `${e.clientY - r.top}px`);
  };

  const who = review && p.author ? `by ${p.author}, ` : "";
  const role = p.required === undefined ? "" : p.required ? ", required" : ", optional";
  const waited = p.waitedDays === undefined ? "" : `, ${waitedText(p.waitedDays).toLowerCase()}`;
  const updated = p.updatedSinceVote ? ", updated since your vote" : "";
  const voted = p.vote ? `, ${p.vote.label.toLowerCase()}` : "";

  return (
    <motion.li
      {...FOLD}
      className={cx(
        s.root,
        p.completed && s.completed,
        compact && s.compact,
        p.selected && s.selected,
        p.focused && s.focused,
        p.hovered && s.hovered,
      )}
      data-pr={p.id}
      data-pr-key={p.pullRequestKey}
      data-pr-items={items.length > 0 ? items.join(",") : undefined}
      {...flags(p)}
      data-tone={p.tone}
      data-density={compact ? "compact" : "normal"}
      role="treeitem"
      aria-level={level}
      aria-selected={p.selected ?? false}
      aria-label={`Pull request ${p.id}, ${p.title}, ${who}${p.statusLabel}${role}${waited}${updated}${voted}`}
      tabIndex={p.focused ? 0 : -1}
      onPointerMove={spotlight}
    >
      <div className={s.body}>
        <div className={s.head} data-card-head="">
          <span className={s.title}>{p.title}</span>
          {review && p.author ? <Avatar name={p.author} person={p.personKey} /> : null}
        </div>
        <div className={s.meta}>
          <RefBadge kind="pr" id={p.id} state={refState(p)} size="sm" title={p.title} />
          <span className={s.status}>{p.statusLabel}</span>
          {p.updatedSinceVote ? (
            <span
              className={s.updated}
              title="Updated since your vote"
              {...(compact ? { role: "img", "aria-label": "Updated since your vote" } : {})}
            >
              <Glyph name="refresh" size={11} />
              {compact ? null : "Updated since your vote"}
            </span>
          ) : null}
          {p.vote ? (
            <span
              className={s.vote}
              data-vote={p.vote.kind}
              title={p.vote.label}
              {...(compact ? { role: "img", "aria-label": p.vote.label } : {})}
            >
              <Glyph name={VOTE_GLYPH[p.vote.kind]} size={11} />
              {compact ? null : p.vote.label}
            </span>
          ) : null}
          {review && p.waitedDays !== undefined ? (
            <span className={cx(s.waited, p.overdue && s.overdue)}>
              <Glyph name="clock" size={11} />
              {compact ? `${p.waitedDays}d` : waitedText(p.waitedDays)}
            </span>
          ) : null}
        </div>
        <AnimatePresence initial={false}>
          {!compact ? (
            <motion.div key="chips" className={s.chips} {...FOLD} style={{ overflow: "hidden" }}>
              {p.required === undefined ? null : (
                <span className={cx(s.chip, p.required && s.required)}>
                  {p.required ? "Required" : "Optional"}
                </span>
              )}
              {items.slice(0, MAX_ITEMS).map((id) => (
                <span key={id} className={s.chip}>
                  #{id}
                </span>
              ))}
              {items.length > MAX_ITEMS ? (
                <span
                  className={s.chip}
                  title={items
                    .slice(MAX_ITEMS)
                    .map((i) => `#${i}`)
                    .join(", ")}
                >
                  +{items.length - MAX_ITEMS}
                </span>
              ) : null}
              <span className={s.repo} title={`Repository ${p.repoName}`}>
                {p.repoName}
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>
        {/* Pointer shortcuts: Enter and the context menu do the same (004/FR-020). */}
        <span className={s.actions} aria-hidden="true">
          <Button
            variant="icon"
            icon="external"
            label="Open in browser"
            tabIndex={-1}
            onClick={p.onOpen}
          />
          <Button
            variant="icon"
            icon="link"
            label="Copy link"
            tabIndex={-1}
            onClick={p.onCopyLink}
          />
        </span>
      </div>
    </motion.li>
  );
}
