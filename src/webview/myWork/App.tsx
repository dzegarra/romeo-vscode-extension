import { type MouseEvent, useEffect, useRef, useState } from "react";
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
import { ensureTabStop, onTreeKey } from "./treeKeys.ts";
import { loadUiState, post, saveUiState, type UiState } from "./vscodeApi.ts";

// The sidebar page (004 T013): draws the view model with the design system's components. All
// data comes from the host; this page keeps only UI state (folds, selection) with setState.

export function App() {
  const [model, setModel] = useState<MyWorkViewModel | undefined>();
  const [ui, setUi] = useState<UiState>(loadUiState);
  const tree = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent<HostMessage>) => {
      if (e.data?.type === "state") setModel(e.data.model);
    };
    window.addEventListener("message", onMessage);
    post({ type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    saveUiState(ui);
  }, [ui]);
  useEffect(() => {
    if (tree.current) ensureTabStop(tree.current);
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
        onSelectId={(id) => open(id)}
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
