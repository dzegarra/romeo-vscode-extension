import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Banner,
  ClosedRow,
  SidebarView,
  SprintGroup,
  SprintTree,
  StatusSection,
  ViewState,
  WorkItemCard,
} from "../components/index.ts";
import type { CardModel, HostMessage, MyWorkViewModel } from "../protocol.ts";
import { flashItem } from "../flash.ts";
import { markMenuTargets, NO_TARGET } from "../contextMenu.ts";
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";
import { post, useHostMessages, useVsCodeState } from "../vscode.ts";

interface UiState {
  /** Fold state by key: `group:<key>`, `section:<group>:<category>`, `closed:<group>`, `card:<id>`. */
  folds: Record<string, boolean>;
  selected?: number;
}

// The sidebar page (004 T013): draws the view model with the design system's components. All
// data comes from the host; this page keeps only UI state (folds, selection) with setState.

export function App() {
  const [model, setModel] = useState<MyWorkViewModel | undefined>();
  const [ui, setUi] = useVsCodeState<UiState>({ folds: {} });
  const tree = useRef<HTMLDivElement>(null);

  useHostMessages(
    useCallback((data: unknown) => {
      const m = data as HostMessage | undefined;
      if (m?.type === "state") setModel(m.model);
    }, []),
  );
  useEffect(() => {
    post({ type: "ready" });
  }, []);
  useEffect(() => {
    if (!tree.current) return;
    ensureTabStop(tree.current);
    markMenuTargets(tree.current);
  });

  const folded = (key: string, byDefault: boolean) => ui.folds[key] ?? byDefault;
  const toggle = (key: string, byDefault: boolean) => () =>
    setUi((u) => ({ ...u, folds: { ...u.folds, [key]: !(u.folds[key] ?? byDefault) } }));
  const open = (id: number) => {
    setUi((u) => ({ ...u, selected: id }));
    post({ type: "open", id });
  };

  const card = (c: CardModel, level: number) => {
    const key = `card:${c.id}`;
    const expanded = ui.folds[key] === undefined ? undefined : !ui.folds[key];
    return (
      <WorkItemCard
        key={c.id}
        {...c}
        level={level}
        {...(expanded === undefined ? {} : { expanded })}
        selected={ui.selected === c.id}
        onToggle={() => {
          const allDone = (c.tasks ?? []).every(
            (t) => t.state.category === "Completed" || t.state.category === "Removed",
          );
          toggle(key, allDone)();
        }}
        onOpen={() => open(c.id)}
        onCopyLink={() => post({ type: "copyLink", id: c.id })}
        onSelectId={(id) => {
          // Listed: go there and select it; not listed: open it (Marker ids).
          if (flashItem(id)) setUi((u) => ({ ...u, selected: id }));
          else open(id);
        }}
      />
    );
  };

  /** A click on a row opens its item (004/FR-012), unless it hit a fold toggle or a button. */
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-toggle], button")) return;
    const row = target.closest<HTMLElement>("[data-id]");
    const id = Number(row?.dataset["id"]);
    if (id) open(id);
  };

  if (!model) return <SidebarView>{null}</SidebarView>;
  const command = (c: string | undefined) => c && post({ type: "command", command: c });
  return (
    <SidebarView>
      {model.banner ? (
        <Banner {...model.banner} onAction={() => command(model.banner?.command)} />
      ) : null}
      {model.viewState ? (
        <ViewState {...model.viewState} onAction={(a) => command(a.command)} />
      ) : (
        <div
          ref={tree}
          data-vscode-context={JSON.stringify(NO_TARGET)}
          onKeyDown={(e) => tree.current && onTreeKey(e.nativeEvent, tree.current, open)}
          onClick={onClick}
        >
          <SprintTree>
            {model.groups.map((g) => (
              <SprintGroup
                key={g.key}
                {...g.header}
                collapsed={folded(`group:${g.key}`, false)}
                onToggle={toggle(`group:${g.key}`, false)}
              >
                {g.sections.map((s) => {
                  const k = `section:${g.key}:${s.category}`;
                  return (
                    <StatusSection
                      key={s.category}
                      category={s.category}
                      count={s.cards.length}
                      expanded={!folded(k, false)}
                      onToggle={toggle(k, false)}
                    >
                      {s.cards.map((c) => card(c, 3))}
                    </StatusSection>
                  );
                })}
                {g.closed.length > 0 ? (
                  <ClosedRow
                    count={g.closed.length}
                    expanded={!folded(`closed:${g.key}`, true)}
                    onToggle={toggle(`closed:${g.key}`, true)}
                  >
                    {g.closed.map((c) => card(c, 3))}
                  </ClosedRow>
                ) : null}
              </SprintGroup>
            ))}
          </SprintTree>
        </div>
      )}
    </SidebarView>
  );
}
