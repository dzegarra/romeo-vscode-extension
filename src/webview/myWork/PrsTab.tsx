import { AnimatePresence } from "motion/react";
import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Button,
  DensityToggle,
  LateSub,
  OptionalDivider,
  PrBox,
  type Density,
} from "../components/index.ts";
import { Glyph } from "../components/icons.tsx";
import {
  type MissingSource,
  parseRetryEnded,
  type PullRequestSectionModel,
  type SidebarViewModel,
} from "../protocol.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import type { MenuFlagsMap } from "../menuFlagsMessage.ts";
import { post, useHostMessages } from "../vscode.ts";
import type { UiState } from "./App.tsx";
import {
  cardElementOf,
  type LinkedLookup,
  prCardElement,
  prUnfoldKey,
  type PrWrites,
} from "./prCards.tsx";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";

// The PRs tab (010 T050, FR-012; 020): two boxes, "Waiting for your review" then "My pull
// requests" (PrBox), each with its own layout toggle (`UiState.prLayout`); a failed box does not
// hide the other. A third section, "Reviewed recently" (009 story 3), comes last and is folded
// until opened (020 US5 moves it into the reviews box).

const MAX_UNFOLDED = 200;
const REVIEWED_FOLD = "prs:reviewed";
type Section = NonNullable<SidebarViewModel["prs"]>["reviews"];

const EMPTY: Record<"reviews" | "mine" | "reviewed", string> = {
  reviewed: "Nothing reviewed lately.",
  reviews: "Nothing waits for your review.",
  mine: "You have no open pull requests.",
};

export interface PrsTabProps {
  prs: NonNullable<SidebarViewModel["prs"]>;
  ui: UiState;
  setUi: (change: Partial<UiState> | ((u: UiState) => Partial<UiState>)) => void;
  /** What the host knows of each target (`menuFlags`, 017). */
  menuFlags?: MenuFlagsMap;
  /** The work item cards the page holds, for the PR card's linked work item. */
  linked?: LinkedLookup;
  /** Where Restart merge and Retarget are, by PR key (020 US2). */
  writes?: PrWrites;
}

export function PrsTab({ prs, ui, setUi, menuFlags, linked, writes }: PrsTabProps) {
  const root = useRef<HTMLDivElement>(null);
  const unfolded = ui.unfolded ?? [];

  useEffect(() => {
    if (!root.current) return;
    ensureTabStop(root.current);
    markMenuTargets(root.current, menuFlags);
  });

  const setUnfolded = (key: string, on: boolean) =>
    setUi((u) => {
      const rest = (u.unfolded ?? []).filter((k) => k !== key);
      return { unfolded: on ? [...rest, key].slice(-MAX_UNFOLDED) : rest };
    });

  /** The layout of the box a card is in (the reviewed section follows the reviews box). */
  const compactAt = (card: HTMLElement) =>
    layoutOf(
      card.closest<HTMLElement>("[data-box]")?.dataset["box"] === "mine" ? "mine" : "reviews",
    ) === "compact";

  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    const card = cardElementOf(target);
    const key = card?.dataset["prKey"];
    if (!card || !key) return;
    if (compactAt(card)) {
      if (card.dataset["density"] === "compact") return setUnfolded(prUnfoldKey(key), true);
      if (target.closest("[data-card-head]")) return setUnfolded(prUnfoldKey(key), false);
    }
    // A click does not open the pull request: the card's buttons, Enter and the menu do.
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const card = cardElementOf(e.target as HTMLElement);
    const key = card?.dataset["prKey"];
    if (card && key && card === e.target && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      if (compactAt(card) && card.dataset["density"] === "compact")
        return setUnfolded(prUnfoldKey(key), true);
      if (compactAt(card) && e.key === " ") return setUnfolded(prUnfoldKey(key), false);
      if (e.key === "Enter") post({ type: "openPullRequest", key });
      return;
    }
    if (root.current) onTreeKey(e.nativeEvent, root.current, () => undefined);
  };

  const folded = ui.folds[REVIEWED_FOLD] ?? true;
  const toggleReviewed = () =>
    setUi((u) => ({
      folds: { ...u.folds, [REVIEWED_FOLD]: !(u.folds[REVIEWED_FOLD] ?? true) },
    }));

  // Retry: busy from the click until the host says the read ended (019 FR-009), as in the Now tab.
  const [retrying, setRetrying] = useState<MissingSource[]>([]);
  useHostMessages(
    useCallback((data: unknown) => {
      const ended = parseRetryEnded(data);
      if (ended) setRetrying((r) => (r.includes(ended) ? r.filter((m) => m !== ended) : r));
    }, []),
  );
  const retry = (source: MissingSource) => {
    setRetrying((r) => (r.includes(source) ? r : [...r, source]));
    try {
      post({ type: "retry", source });
    } catch {
      setRetrying((r) => r.filter((m) => m !== source));
    }
  };

  const layoutOf = (id: "reviews" | "mine"): Density => ui.prLayout?.[id] ?? "normal";
  const setLayout = (id: "reviews" | "mine", layout: Density) => {
    setUi((u) => ({ prLayout: { ...u.prLayout, [id]: layout }, unfolded: [] }));
  };

  const cardList = (known: PullRequestSectionModel, compact: boolean, divide = false) => {
    // The reviews box: a thin line before the first optional card when required ones come before it.
    const firstOptional = divide ? known.cards.findIndex((c) => c.required === false) : -1;
    return (
      <ul className="prs-list" role="group">
        <AnimatePresence initial={false}>
          {known.cards.flatMap((c, i) => [
            ...(i === firstOptional && i > 0 ? [<OptionalDivider key="optional:divider" />] : []),
            prCardElement(c, {
              compact: compact && !unfolded.includes(prUnfoldKey(c.key)),
              selected: false,
              level: 2,
              ...(linked ? { linked } : {}),
              ...(writes ? { writes } : {}),
            }),
          ])}
        </AnimatePresence>
      </ul>
    );
  };

  /** The reviews box's options: show or hide the optional reviews (020 FR-005, saved in the settings). */
  const optionsOf = (known: PullRequestSectionModel | undefined) => {
    const hidden = known?.hiddenOptional ?? 0;
    const shown = known?.cards.some((c) => c.required === false) ?? false;
    if (!known || (hidden === 0 && !shown)) return undefined;
    return (
      <Button
        variant="mini"
        onClick={() => post({ type: "setPrOption", key: "includeOptional", value: !shown })}
      >
        {shown ? "Hide optional" : `Show optional (${hidden})`}
      </Button>
    );
  };

  const box = (
    id: "reviews" | "mine",
    s: Section,
    fallbackTitle: string,
    source: MissingSource,
  ) => {
    const known = "cards" in s ? (s as PullRequestSectionModel) : undefined;
    const layout = layoutOf(id);
    return (
      <PrBox
        key={id}
        id={id}
        className="prs-section"
        title={known?.title ?? fallbackTitle}
        {...(known ? { count: known.cards.length } : {})}
        {...(id === "reviews" && known && (known.overdue || known.dueSoon)
          ? { sub: <LateSub overdue={known.overdue ?? 0} dueSoon={known.dueSoon ?? 0} /> }
          : {})}
        {...(id === "reviews" && optionsOf(known) ? { options: optionsOf(known) } : {})}
        {...("failed" in s ? { failed: s.failed } : {})}
        loading={!known && !("failed" in s)}
        density={layout}
        onRetry={() => retry(source)}
        retrying={retrying.includes(source)}
        empty={EMPTY[id]}
        tools={<DensityToggle value={layout} onChange={(next) => setLayout(id, next)} />}
      >
        {known ? cardList(known, layout === "compact", id === "reviews") : null}
      </PrBox>
    );
  };

  const reviewedSection = (s: PullRequestSectionModel) => {
    const open = !folded;
    return (
      <li
        key="reviewed"
        data-box="reviewed"
        className="prs-section"
        role="treeitem"
        aria-level={1}
        aria-expanded={open}
        tabIndex={-1}
        aria-label={`${s.title}, ${s.cards.length}`}
      >
        <div className="prs-section-head prs-section-fold" data-toggle="" onClick={toggleReviewed}>
          <span className="prs-section-title">{s.title}</span>
          <span className="prs-section-count">{s.cards.length}</span>
          <span className="prs-section-rule" />
          <Glyph name={open ? "chevron-down" : "chevron-right"} size={14} />
        </div>
        {!open ? null : s.cards.length === 0 ? (
          <div className="prs-note">{EMPTY.reviewed}</div>
        ) : (
          cardList(s, layoutOf("reviews") === "compact")
        )}
      </li>
    );
  };

  return (
    <>
      <div
        ref={root}
        data-vscode-context={JSON.stringify(NO_TARGET)}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <ul className="prs-tree" role="tree" aria-label="Pull requests">
          {box("reviews", prs.reviews, "Waiting for your review", "reviews")}
          {box("mine", prs.mine, "My pull requests", "pullRequests")}
          {prs.reviewed ? reviewedSection(prs.reviewed) : null}
        </ul>
      </div>
    </>
  );
}
