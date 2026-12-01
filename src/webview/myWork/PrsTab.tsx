import { AnimatePresence } from "motion/react";
import { type KeyboardEvent, type MouseEvent, useEffect, useRef } from "react";
import { DensityToggle } from "../components/index.ts";
import { Glyph } from "../components/icons.tsx";
import type { PullRequestSectionModel, SidebarViewModel } from "../protocol.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import type { MenuFlagsMap } from "../menuFlagsMessage.ts";
import { post } from "../vscode.ts";
import type { UiState } from "./App.tsx";
import { cardElementOf, type LinkedLookup, prCardElement, prUnfoldKey } from "./prCards.tsx";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";

// The PRs tab (010 T050, FR-012): "Waiting for your review" (009), then "My pull requests"
// (008), as plain titled sections with their counts, and the density toggle of the Work tab. A
// third section, "Reviewed recently" (009 story 3), comes last and is folded until opened.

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
}

export function PrsTab({ prs, ui, setUi, menuFlags, linked }: PrsTabProps) {
  const root = useRef<HTMLDivElement>(null);
  const compactMode = ui.density === "compact";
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

  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    const card = cardElementOf(target);
    const key = card?.dataset["prKey"];
    if (!card || !key) return;
    if (compactMode) {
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
      if (compactMode && card.dataset["density"] === "compact")
        return setUnfolded(prUnfoldKey(key), true);
      if (compactMode && e.key === " ") return setUnfolded(prUnfoldKey(key), false);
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

  const section = (id: "reviews" | "mine" | "reviewed", s: Section, fallbackTitle: string) => {
    const known = "cards" in s ? (s as PullRequestSectionModel) : undefined;
    const title = known?.title ?? fallbackTitle;
    const foldable = id === "reviewed";
    const open = !foldable || !folded;
    return (
      <li
        key={id}
        className="prs-section"
        role="treeitem"
        aria-level={1}
        aria-expanded={open}
        tabIndex={-1}
        aria-label={known ? `${title}, ${known.cards.length}` : title}
      >
        <div
          className={foldable ? "prs-section-head prs-section-fold" : "prs-section-head"}
          {...(foldable ? { "data-toggle": "", onClick: toggleReviewed } : {})}
        >
          <span className="prs-section-title">{title}</span>
          {known ? <span className="prs-section-count">{known.cards.length}</span> : null}
          <span className="prs-section-rule" />
          {foldable ? <Glyph name={open ? "chevron-down" : "chevron-right"} size={14} /> : null}
        </div>
        {!open ? null : "failed" in s ? (
          <div className="prs-note prs-note-failed" role="status">
            <Glyph name="alert" size={13} />
            <span>{s.failed}</span>
          </div>
        ) : !known ? (
          <div className="prs-note" role="status">
            Loading…
          </div>
        ) : known.cards.length === 0 ? (
          <div className="prs-note">{EMPTY[id]}</div>
        ) : (
          <ul className="prs-list" role="group">
            <AnimatePresence initial={false}>
              {known.cards.map((c) =>
                prCardElement(c, {
                  compact: compactMode && !unfolded.includes(prUnfoldKey(c.key)),
                  selected: false,
                  level: 2,
                  ...(linked ? { linked } : {}),
                }),
              )}
            </AnimatePresence>
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="work-toolbar prs-toolbar">
        <DensityToggle
          value={ui.density ?? "normal"}
          onChange={(density) => setUi({ density, unfolded: [] })}
        />
      </div>
      <div
        ref={root}
        data-vscode-context={JSON.stringify(NO_TARGET)}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <ul className="prs-tree" role="tree" aria-label="Pull requests">
          {section("reviews", prs.reviews, "Waiting for your review")}
          {section("mine", prs.mine, "My pull requests")}
          {prs.reviewed ? section("reviewed", prs.reviewed, "Reviewed recently") : null}
        </ul>
      </div>
    </>
  );
}
