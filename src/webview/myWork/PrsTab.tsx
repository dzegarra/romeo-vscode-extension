import { AnimatePresence } from "motion/react-sync";
import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BoxDivider,
  Button,
  COMPLETED_PERIODS,
  DensityToggle,
  HiddenSub,
  LateSub,
  OptionalDivider,
  PeriodSelect,
  PrBox,
  REVIEWED_PERIODS,
  type Density,
} from "../components/index.ts";
import {
  type MissingSource,
  parseRetryEnded,
  type PrOptionsModel,
  type PullRequestSectionModel,
  type SidebarViewModel,
} from "../protocol.ts";
import { DEFAULT_PR_OPTIONS } from "../../core/sidebar/prOptions.ts";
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
// hide the other. Each box has its options row (020 US5): Show optional and the Reviewed period
// in the reviews box, Show drafts and the Completed period in mine; what a period lists comes
// after the open cards under "Reviewed · N" and "Completed · N".

const MAX_UNFOLDED = 200;
type Section = NonNullable<SidebarViewModel["prs"]>["reviews"];

const EMPTY: Record<"reviews" | "mine", string> = {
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
  const options: PrOptionsModel = prs.options ?? DEFAULT_PR_OPTIONS;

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

  /** Whether the box a card is in is compact. */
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

  const cardList = (known: PullRequestSectionModel, compact: boolean, id: "reviews" | "mine") => {
    const card = (c: PullRequestSectionModel["cards"][number]) =>
      prCardElement(c, {
        compact: compact && !unfolded.includes(prUnfoldKey(c.key)),
        selected: false,
        level: 2,
        ...(linked ? { linked } : {}),
        ...(writes ? { writes } : {}),
      });
    // Reviews: a thin line before the first optional card when required ones come before it.
    const firstOptional =
      id === "reviews" ? known.cards.findIndex((c) => c.required === false) : -1;
    // Mine: the completed cards come last, under "Completed · N".
    const completed = id === "mine" ? known.cards.filter((c) => c.completed).length : 0;
    const firstCompleted = completed ? known.cards.findIndex((c) => c.completed) : -1;
    const reviewed = id === "reviews" ? (known.reviewed ?? []) : [];
    return (
      <ul className="prs-list" role="group">
        <AnimatePresence presenceAffectsLayout={false} initial={false}>
          {known.cards.flatMap((c, i) => [
            ...(i === firstOptional && i > 0 ? [<OptionalDivider key="optional:divider" />] : []),
            ...(i === firstCompleted
              ? [
                  <BoxDivider
                    key="completed:divider"
                    label="Completed"
                    text={`Completed · ${completed}`}
                  />,
                ]
              : []),
            card(c),
          ])}
          {reviewed.length
            ? [
                <BoxDivider
                  key="reviewed:divider"
                  label="Reviewed"
                  text={`Reviewed · ${reviewed.length}`}
                />,
                ...reviewed.map(card),
              ]
            : []}
        </AnimatePresence>
      </ul>
    );
  };

  const setOption = (key: keyof PrOptionsModel, value: boolean | string) =>
    post({ type: "setPrOption", key, value });

  /** The options row of a box (020 FR-005, FR-009): saved in the settings, the box redraws from them. */
  const optionsOf = (id: "reviews" | "mine", known: PullRequestSectionModel | undefined) => {
    if (!known) return undefined;
    if (id === "reviews") {
      const hidden = known.hiddenOptional ?? 0;
      const shown = known.cards.some((c) => c.required === false);
      return (
        <>
          {hidden === 0 && !shown ? null : (
            <Button
              variant="secondary"
              compact
              onClick={() => setOption("includeOptional", !shown)}
            >
              {shown ? "Hide optional" : `Show optional (${hidden})`}
            </Button>
          )}
          <PeriodSelect
            title="Reviewed period"
            options={REVIEWED_PERIODS}
            value={options.reviewedPeriod}
            onChange={(v) => setOption("reviewedPeriod", v)}
          />
        </>
      );
    }
    return (
      <>
        <Button
          variant="secondary"
          compact
          onClick={() => setOption("showDrafts", !options.showDrafts)}
        >
          {options.showDrafts ? "Hide drafts" : "Show drafts"}
        </Button>
        <PeriodSelect
          title="Completed period"
          options={COMPLETED_PERIODS}
          value={options.completedPeriod}
          onChange={(v) => setOption("completedPeriod", v)}
        />
      </>
    );
  };

  /** The sub line of a box: what its head counts or its options hide. */
  const subOf = (id: "reviews" | "mine", known: PullRequestSectionModel | undefined) => {
    if (!known) return undefined;
    if (id === "reviews")
      return known.overdue || known.dueSoon ? (
        <LateSub overdue={known.overdue ?? 0} dueSoon={known.dueSoon ?? 0} />
      ) : undefined;
    return known.hiddenDrafts || known.hiddenCompleted ? (
      <HiddenSub drafts={known.hiddenDrafts ?? 0} completed={known.hiddenCompleted ?? 0} />
    ) : undefined;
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
        {...(subOf(id, known) ? { sub: subOf(id, known) } : {})}
        {...(optionsOf(id, known) ? { options: optionsOf(id, known) } : {})}
        {...("failed" in s ? { failed: s.failed } : {})}
        loading={!known && !("failed" in s)}
        density={layout}
        onRetry={() => retry(source)}
        retrying={retrying.includes(source)}
        {...(known?.reviewed?.length ? {} : { empty: EMPTY[id] })}
        tools={<DensityToggle value={layout} onChange={(next) => setLayout(id, next)} />}
      >
        {known ? cardList(known, layout === "compact", id) : null}
      </PrBox>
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
        </ul>
      </div>
    </>
  );
}
