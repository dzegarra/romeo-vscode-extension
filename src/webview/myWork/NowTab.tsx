import {
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { CleanRow, NeedsYouGroup, NeedsYouQueue } from "../components/index.ts";
import {
  type CardModel,
  type MissingSource,
  type NeedsYouEntryModel,
  type NeedsYouVerb,
  parseRetryEnded,
  type SidebarViewModel,
} from "../protocol.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import type { MenuFlagsMap } from "../menuFlagsMessage.ts";
import { post, useHostMessages } from "../vscode.ts";
import { SidebarWorkItemCard } from "./SidebarCards.tsx";
import type { UiState } from "./App.tsx";
import { isTasksOpen, toggledTasks } from "./taskLists.ts";
import {
  cardElementOf,
  type LinkedLookup,
  prCardElement,
  unfoldKeyOf,
  type PrWrites,
} from "./prCards.tsx";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";

// The Now tab (010 T050, story 2): the queue of what needs the user, as compact cards that
// unfold on a click (FR-013), the clean row, and the empty and failed states. The host builds
// the queue; the page keeps only which cards are unfolded, for as long as it is drawn.

const VERBS: Exclude<NeedsYouVerb, "clean">[] = ["review", "unblock", "finish", "ship"];
/** One hint per verb whose cards do not say why they are there. */
const HINTS: Partial<Record<NeedsYouVerb, string>> = {
  finish: "PR merged · every task closed",
  ship: "Nothing blocks",
};

export interface NowTabProps {
  now: NonNullable<SidebarViewModel["now"]>;
  selected?: number;
  open: (id: number) => void;
  /** What the host knows of each target (`menuFlags`, 017). */
  menuFlags?: MenuFlagsMap;
  /** The work item cards the page holds, for the PR card's linked work item. */
  linked?: LinkedLookup;
  /** Where Restart merge and Retarget are, by PR key (020 US2). */
  writes?: PrWrites;
  /** The page's saved state: `foldedWorking` holds the working-on cards folded to Compact. */
  ui?: Pick<UiState, "foldedWorking" | "tasksOpen" | "tasksClosed">;
  setUi?: (patch: (u: UiState) => Partial<UiState>) => void;
}

const MAX_FOLDED = 200;

interface NowCardRowProps {
  c: CardModel;
  level: number;
  density: "compact" | "normal";
  selected: boolean;
  open: (id: number) => void;
  /** Present when the page drives the task lists. */
  tasksOpen?: boolean;
  setUi?: NowTabProps["setUi"];
}

/** One card of the tab; value props and stable functions only, so a changed card alone redraws. */
const NowCardRow = memo(function NowCardRow({
  c,
  level,
  density,
  selected,
  open,
  tasksOpen,
  setUi,
}: NowCardRowProps) {
  const { id } = c;
  const onOpen = useCallback(() => open(id), [open, id]);
  const onToggleTasks = useCallback(
    () => setUi?.((u) => toggledTasks(u, id, !isTasksOpen(id, u))),
    [setUi, id],
  );
  return (
    <SidebarWorkItemCard
      item={c}
      level={level}
      density={density}
      selected={selected}
      onOpen={onOpen}
      {...(tasksOpen === undefined ? {} : { tasksOpen, onToggleTasks })}
    />
  );
});

export function NowTab({ now, selected, open, menuFlags, linked, writes, ui, setUi }: NowTabProps) {
  const root = useRef<HTMLDivElement>(null);
  const [unfolded, setUnfolded] = useState<string[]>([]);

  useEffect(() => {
    if (!root.current) return;
    ensureTabStop(root.current);
    markMenuTargets(root.current, menuFlags);
  });

  // Retry: busy from the click until the host says the read ended (`retryEnded`, whatever came of
  // it) or that source leaves the missing list. No timer: the host always ends it (019 FR-009).
  const [retrying, setRetrying] = useState<MissingSource[]>([]);
  useEffect(() => {
    setRetrying((r) =>
      r.every((m) => now.missing.includes(m)) ? r : r.filter((m) => now.missing.includes(m)),
    );
  }, [now.missing]);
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

  const folded = ui?.foldedWorking ?? [];
  const setFolded = (id: number, on: boolean) =>
    setUi?.((u) => {
      const rest = (u.foldedWorking ?? []).filter((x) => x !== id);
      return { foldedWorking: on ? [...rest, id].slice(-MAX_FOLDED) : rest };
    });

  const toggle = (key: string, on: boolean) =>
    setUnfolded((u) => (on ? [...u.filter((k) => k !== key), key] : u.filter((k) => k !== key)));

  /** The shared sidebar card of a model; a card without its model (not built yet) is not drawn. */
  const workItemCard = (
    c: CardModel,
    at: { key: string; level: number; density: "compact" | "normal" },
  ) => (
    <NowCardRow
      key={at.key}
      c={c}
      level={at.level}
      density={at.density}
      selected={selected === c.id}
      open={open}
      {...(ui ? { tasksOpen: isTasksOpen(c.id, ui), setUi } : {})}
    />
  );

  const entry = (e: NeedsYouEntryModel) => {
    const compact = !unfolded.includes(e.key);
    const s = e.subject;
    if (s.kind === "pr")
      return prCardElement(s.card, {
        compact,
        selected: false,
        level: 2,
        ...(linked ? { linked } : {}),
        ...(writes ? { writes } : {}),
      });
    if (s.kind === "workItem")
      return workItemCard(s.card, {
        key: e.key,
        level: 2,
        density: compact ? "compact" : "normal",
      });
    return null;
  };

  /** A compact card unfolds; the title line of an unfolded one folds it; elsewhere nothing opens. */
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-toggle], button")) return;
    // A "Working on" card folds and unfolds by its head, remembered by the item id (019 US4).
    const working = target.closest("[data-working-on]") ? cardElementOf(target) : null;
    if (working) {
      const id = Number(working.dataset["id"]);
      if (working.dataset["density"] === "compact") return setFolded(id, false);
      if (target.closest("[data-card-head]")) return setFolded(id, true);
      return;
    }
    const card = cardElementOf(target);
    const key = card && unfoldKeyOf(card);
    if (card && key) {
      if (card.dataset["density"] === "compact") return toggle(key, true);
      if (target.closest("[data-card-head]")) return toggle(key, false);
    }
    // A click does not open the item: the card's buttons, Enter and the menu do.
  };

  /** Enter or Space unfolds a compact card; Enter opens an unfolded one, Space folds it. */
  const onKeyDown = (e: KeyboardEvent) => {
    const working = (e.target as HTMLElement).closest("[data-working-on]")
      ? cardElementOf(e.target as HTMLElement)
      : null;
    if (working && working === e.target && (e.key === "Enter" || e.key === " ")) {
      const id = Number(working.dataset["id"]);
      if (working.dataset["density"] === "compact") {
        e.preventDefault();
        return setFolded(id, false);
      }
      if (e.key === " ") {
        e.preventDefault();
        return setFolded(id, true);
      }
    }
    const card = working ? null : cardElementOf(e.target as HTMLElement);
    if (card && card === e.target && (e.key === "Enter" || e.key === " ")) {
      const key = unfoldKeyOf(card);
      e.preventDefault();
      if (card.dataset["density"] === "compact") return key && toggle(key, true);
      if (e.key === " ") return key && toggle(key, false);
      const pr = card.dataset["prKey"];
      if (pr) return post({ type: "openPullRequest", key: pr });
    }
    if (root.current) onTreeKey(e.nativeEvent, root.current, open);
  };

  const clean = now.queue.find((e) => e.subject.kind === "branches");
  return (
    <div
      ref={root}
      data-vscode-context={JSON.stringify(NO_TARGET)}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <NeedsYouQueue
        missing={now.missing}
        loading={now.loading ?? false}
        onRetry={retry}
        noRetry={now.noRetry ?? []}
        retrying={retrying}
        workingOn={
          now.workingOn.length > 0 ? (
            <NeedsYouGroup verb="workingOn">
              {now.workingOn.map((c) =>
                workItemCard(c, {
                  key: String(c.id),
                  level: 2,
                  density: folded.includes(c.id) ? "compact" : "normal",
                }),
              )}
            </NeedsYouGroup>
          ) : null
        }
      >
        {VERBS.flatMap((verb) => {
          const entries = now.queue.filter((e) => e.verb === verb);
          if (entries.length === 0) return [];
          const hint = HINTS[verb];
          return [
            <NeedsYouGroup key={verb} verb={verb} {...(hint ? { hint } : {})}>
              {entries.map(entry)}
            </NeedsYouGroup>,
          ];
        })}
        {clean && clean.subject.kind === "branches" ? (
          <CleanRow
            key="clean"
            count={clean.subject.count}
            onOpen={() => post({ type: "openCleanup" })}
          />
        ) : null}
      </NeedsYouQueue>
    </div>
  );
}
