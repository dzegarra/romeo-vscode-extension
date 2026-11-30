import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { CleanRow, NeedsYouGroup, NeedsYouQueue, WorkItemCard } from "../components/index.ts";
import type { NeedsYouEntryModel, NeedsYouVerb, SidebarViewModel } from "../protocol.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import type { MenuFlagsMap } from "../menuFlagsMessage.ts";
import { post } from "../vscode.ts";
import { cardElementOf, prCardElement, unfoldKeyOf } from "./prCards.tsx";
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
}

export function NowTab({ now, selected, open, menuFlags }: NowTabProps) {
  const root = useRef<HTMLDivElement>(null);
  const [unfolded, setUnfolded] = useState<string[]>([]);

  useEffect(() => {
    if (!root.current) return;
    ensureTabStop(root.current);
    markMenuTargets(root.current, menuFlags);
  });

  const toggle = (key: string, on: boolean) =>
    setUnfolded((u) => (on ? [...u.filter((k) => k !== key), key] : u.filter((k) => k !== key)));

  const entry = (e: NeedsYouEntryModel) => {
    const compact = !unfolded.includes(e.key);
    const s = e.subject;
    if (s.kind === "pr") return prCardElement(s.card, { compact, selected: false, level: 2 });
    if (s.kind === "workItem")
      return (
        <WorkItemCard
          key={e.key}
          {...s.card}
          level={2}
          density={compact ? "compact" : "normal"}
          selected={selected === s.card.id}
          onOpen={() => open(s.card.id)}
          onOpenDetails={(id) => post({ type: "openDetails", id })}
          onCopyLink={() => post({ type: "copyLink", id: s.card.id })}
        />
      );
    return null;
  };

  /** A compact card unfolds; the title line of an unfolded one folds it; elsewhere nothing opens. */
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-toggle], button")) return;
    // "Working on" cards stay Normal: a click opens the item.
    const card = target.closest("[data-working-on]") ? null : cardElementOf(target);
    const key = card && unfoldKeyOf(card);
    if (card && key) {
      if (card.dataset["density"] === "compact") return toggle(key, true);
      if (target.closest("[data-card-head]")) return toggle(key, false);
    }
    // A click does not open the item: the card's buttons, Enter and the menu do.
  };

  /** Enter or Space unfolds a compact card; Enter opens an unfolded one, Space folds it. */
  const onKeyDown = (e: KeyboardEvent) => {
    const card = (e.target as HTMLElement).closest("[data-working-on]")
      ? null
      : cardElementOf(e.target as HTMLElement);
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
        workingOn={
          now.workingOn.length > 0 ? (
            <NeedsYouGroup verb="workingOn">
              {now.workingOn.map(({ card: _card, ...c }) => (
                <WorkItemCard
                  key={c.id}
                  {...c}
                  level={2}
                  density="normal"
                  selected={selected === c.id}
                  onOpen={() => open(c.id)}
                  onOpenDetails={(id) => post({ type: "openDetails", id })}
                  onCopyLink={() => post({ type: "copyLink", id: c.id })}
                />
              ))}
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
