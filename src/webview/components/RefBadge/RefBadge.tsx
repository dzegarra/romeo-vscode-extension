import type { PrChipState } from "../../../core/cards/models.ts";
import { cx } from "../cx.ts";
import { Glyph, TypeGlyph, type GlyphName } from "../icons.tsx";
import type { Category, TypeInfo } from "../types.ts";
import s from "./RefBadge.module.css";

export type RefBadgePrState = "draft" | "active" | "merged" | "abandoned";

interface Common {
  id: number;
  size?: "sm" | "md";
  /** The item or PR title, for the native tooltip. */
  title?: string;
  /** Makes the badge a button; the click does not reach the card around it. */
  onClick?: () => void;
  /** `-1` keeps the badge out of the tab order (a card that is already one stop); `0` makes a plain badge a stop. */
  tabIndex?: -1 | 0;
  /** A short type label (`refAbbrev`) between the icon and the id; the tooltip carries the full type name. */
  abbrev?: string;
}

export interface WorkItemRefProps extends Common {
  kind: "item";
  type: TypeInfo;
  /** Colours the badge by state category; leave out for the neutral badge. */
  category?: Category;
  stateName?: string;
}

export interface PullRequestRefProps extends Common {
  kind: "pr";
  state: RefBadgePrState;
  /** Why the PR needs the user (`NEEDS_YOU_TEXT`); set turns the badge amber. */
  needsYou?: string;
  /**
   * Makes the badge a right-click target of the pull request (017): `data-pr-key` (`<repoId>/<id>`)
   * and `data-pr`, plus `data-pr-open` / `data-pr-draft` and the ids of its work items. Attributes
   * only: `markMenuTargets` writes the menu context from them.
   */
  menu?: { key: string; open?: boolean; draft?: boolean; workItems?: number[] };
}

/** A pull request as the fold row of a work item card tells it (FR-003): icon, edge and colour. */
export interface PullRequestChipProps extends Common {
  kind: "prChip";
  chip: PrChipState;
  /** Same right-click target attributes as the `pr` badge (017). */
  menu?: PullRequestRefProps["menu"];
}

export type RefBadgeProps = WorkItemRefProps | PullRequestRefProps | PullRequestChipProps;

const CHIP_NAME: Record<PrChipState, string> = {
  draft: "Draft",
  inReview: "In review",
  ciFailed: "CI failed",
  ready: "Ready to merge",
  completed: "Completed",
};

/** FR-016: `git-pr` for every state but draft and abandoned; the colour and edge tell the state. */
const CHIP_GLYPH: Record<PrChipState, GlyphName> = {
  draft: "git-pr-draft",
  inReview: "git-pr",
  ciFailed: "git-pr",
  ready: "git-pr",
  completed: "git-pr",
};

const PR_NAME: Record<RefBadgePrState, string> = {
  draft: "Draft",
  active: "Published",
  merged: "Merged",
  abandoned: "Abandoned",
};

const PR_GLYPH: Record<RefBadgePrState, GlyphName> = {
  draft: "git-pr-draft",
  active: "git-pr",
  merged: "git-pr",
  abandoned: "git-pr-closed",
};

/** The native tooltip: type, id, title, state and, for a PR that needs the user, why. */
export function refBadgeTooltip(p: RefBadgeProps): string {
  // The chip in a fold sits next to the title: its tooltip is "PR <id> · <state>" (the board).
  if (p.kind === "prChip") return `PR ${p.id} · ${CHIP_NAME[p.chip]}`;
  const head = p.kind === "item" ? `${p.type.name} ${p.id}` : `Pull request ${p.id}`;
  const state = p.kind === "item" ? p.stateName : PR_NAME[p.state];
  return [head, p.title, state, p.kind === "pr" ? p.needsYou : undefined]
    .filter(Boolean)
    .join(" · ");
}

export function RefBadge(p: RefBadgeProps) {
  const size = p.size ?? "md";
  const tooltip = refBadgeTooltip(p);
  const tone =
    p.kind === "item"
      ? p.category
        ? s[p.category]
        : s.neutral
      : p.kind === "prChip"
        ? s[`chip${p.chip}`]
        : p.needsYou
          ? s.needsYou
          : s[`pr${p.state}`];
  const style = p.kind === "item" ? { ["--type" as string]: p.type.color } : undefined;
  const content = (
    <>
      {p.kind === "item" ? (
        <span className={s.icon}>
          <TypeGlyph icon={p.type.icon} />
        </span>
      ) : (
        <span className={s.icon}>
          <Glyph name={p.kind === "prChip" ? CHIP_GLYPH[p.chip] : PR_GLYPH[p.state]} size={11} />
        </span>
      )}
      {p.abbrev ? <span>{p.abbrev}</span> : null}
      <span className={s.id}>{p.id}</span>
    </>
  );
  const menu =
    p.kind !== "item" && p.menu
      ? {
          "data-pr": p.id,
          "data-pr-key": p.menu.key,
          "data-pr-open": p.menu.open ? "1" : "0",
          "data-pr-draft": p.menu.draft ? "1" : "0",
          "data-pr-items": p.menu.workItems?.length ? p.menu.workItems.join(",") : undefined,
        }
      : undefined;
  const className = cx(s.root, s[size], tone, p.onClick && s.button);
  if (!p.onClick)
    return (
      <span
        className={className}
        style={style}
        title={tooltip}
        role="img"
        aria-label={tooltip}
        tabIndex={p.tabIndex}
        {...menu}
      >
        {content}
      </span>
    );
  const onClick = p.onClick;
  return (
    <button
      type="button"
      className={className}
      style={style}
      title={tooltip}
      aria-label={tooltip}
      tabIndex={p.tabIndex}
      {...menu}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {content}
    </button>
  );
}
