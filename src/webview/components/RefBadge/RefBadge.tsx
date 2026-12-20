import type { CSSProperties } from "react";
import type { PrChipState } from "../../../core/cards/models.ts";
import { Badge, badgeClasses } from "../Badge/Badge.tsx";
import { Button as KitButton } from "../ui/button/button.tsx";
import { cn } from "../../lib/cn.ts";
import { Glyph, TypeGlyph, type GlyphName } from "../icons.tsx";
import type { Category, TypeInfo } from "../types.ts";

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

/** How a state draws: the colour, and the edge and fill that set it apart. */
interface Look {
  tone: string;
  dashed?: boolean;
  solid?: boolean;
  struck?: boolean;
  /** Extra classes: a quiet edge, a transparent fill. */
  extra?: string;
}

const QUIET = "border-hairline-strong";
const FAINT = "bg-transparent";

const CATEGORY: Record<Category | "neutral", Look> = {
  neutral: { tone: "var(--fg-muted)", extra: `${QUIET} ${FAINT}` },
  Unknown: { tone: "var(--fg-muted)" },
  Proposed: { tone: "var(--fg-muted)", dashed: true },
  InProgress: { tone: "var(--link)" },
  Resolved: { tone: "var(--warning-fg)" },
  Completed: { tone: "var(--success)", solid: true },
  Removed: { tone: "var(--fg-muted)", struck: true, extra: QUIET },
};

const PR: Record<RefBadgePrState, Look> = {
  draft: { tone: "var(--fg-muted)", dashed: true },
  active: { tone: "var(--link)" },
  merged: { tone: "var(--success)", solid: true },
  abandoned: { tone: "var(--fg-muted)", struck: true, extra: QUIET },
};

const CHIP: Record<PrChipState, Look> = {
  draft: { tone: "var(--fg-muted)", dashed: true, extra: FAINT },
  inReview: { tone: "var(--link)" },
  ciFailed: { tone: "var(--danger)", extra: "border-danger" },
  ready: { tone: "var(--success)", extra: "border-success" },
  completed: { tone: "var(--success)", solid: true },
};

const NEEDS_YOU: Look = { tone: "var(--warning-fg)", extra: "border-warning" };

export function RefBadge(p: RefBadgeProps) {
  const size = p.size ?? "md";
  const tooltip = refBadgeTooltip(p);
  const look: Look =
    p.kind === "item"
      ? CATEGORY[p.category ?? "neutral"]
      : p.kind === "prChip"
        ? CHIP[p.chip]
        : p.needsYou
          ? NEEDS_YOU
          : PR[p.state];
  const sm = size === "sm";
  const content = (
    <>
      <span className="inline-grid flex-none place-items-center text-(--type,var(--tone)) group-data-[solid]:text-success-fg">
        {p.kind === "item" ? (
          <TypeGlyph icon={p.type.icon} />
        ) : (
          <Glyph
            name={p.kind === "prChip" ? CHIP_GLYPH[p.chip] : PR_GLYPH[p.state]}
            size={sm ? 10 : 11}
          />
        )}
      </span>
      {p.abbrev ? <span>{p.abbrev}</span> : null}
      <span className={look.struck ? "line-through" : undefined}>{p.id}</span>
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
  // The icon keeps the type colour; the whole badge takes the state's.
  const style = {
    "--tone": look.tone,
    ...(p.kind === "item" ? { "--type": p.type.color } : {}),
  } as CSSProperties;
  const classes = cn(
    "group flex-none align-middle font-mono text-(--tone)",
    look.solid && "text-success-fg",
    look.extra,
  );
  if (!p.onClick)
    return (
      <Badge
        tone="color"
        size={size}
        dashed={look.dashed}
        solid={look.solid}
        style={style}
        className={classes}
        title={tooltip}
        role="img"
        aria-label={tooltip}
        tabIndex={p.tabIndex}
        data-solid={look.solid ? "" : undefined}
        {...menu}
      >
        {content}
      </Badge>
    );
  const onClick = p.onClick;
  return (
    <KitButton
      variant="raw"
      // The kit always renders the busy face: an empty label keeps it out of the button's text.
      loadingLabel=""
      style={style}
      className={cn(
        badgeClasses({ tone: "color", size, dashed: look.dashed, solid: look.solid }),
        "inline-flex h-5 cursor-pointer items-center rounded-xs border px-1.5 text-[length:var(--text-badge-size)] font-medium hover:[&_span:last-child]:underline",
        sm && "h-4 px-1 text-[length:var(--text-badge-sm-size)]",
        classes,
      )}
      title={tooltip}
      aria-label={tooltip}
      tabIndex={p.tabIndex}
      data-solid={look.solid ? "" : undefined}
      {...menu}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {content}
    </KitButton>
  );
}
