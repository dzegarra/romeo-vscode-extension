import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActionBar,
  Avatar,
  BeforeCompletion,
  BranchList,
  DependencyList,
  DetailsHeader,
  DetailsLayout,
  DetailsPageState,
  FieldList,
  RichText,
  StateBar,
  StateMarker,
  Track,
  TypeMarker,
} from "../components/index.ts";
import type { ActionBarName } from "../components/ActionBar/ActionBar.tsx";
import type { Category } from "../components/types.ts";
import type {
  DetailsActionName,
  DetailsHostMessage,
  DetailsMessage,
  DetailsViewModel,
} from "../detailsProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";

/** What the page keeps while it is hidden: where it was scrolled and which texts were unfolded. */
export interface UiState {
  scroll: number;
  /** Unfolded rich texts by label. */
  folds: Record<string, boolean>;
  /** "Show N more fields" of the Details box is unfolded. */
  moreFields?: boolean;
}

const send = (m: DetailsMessage): void => vsCodeApi().postMessage(m);

// The details page (012): it draws the view model the host posts and keeps only what the reader
// did with the page (scroll, folds) in the webview state. The parts of the later stories (track,
// actions, branches, before completion, dependencies, activity) are drawn when their models fill in.

export function App() {
  const [model, setModel] = useState<DetailsViewModel | undefined>();
  const [ui, setUi] = useVsCodeState<UiState>({ scroll: 0, folds: {} });
  const restored = useRef(false);
  // The action in progress: it stays until the host posts the next state.
  const [running, setRunning] = useState<DetailsActionName | undefined>();

  useHostMessages(
    useCallback((data: unknown) => {
      const m = data as DetailsHostMessage | undefined;
      if (m?.type === "state") {
        setModel(m.model);
        setRunning(undefined);
      }
    }, []),
  );
  useEffect(() => {
    send({ type: "ready" });
  }, []);

  const drawn = model?.status === "ready" && model.header !== undefined;

  // The saved scroll comes back once, when the item is first drawn.
  useLayoutEffect(() => {
    if (!drawn || restored.current) return;
    restored.current = true;
    window.scrollTo(0, ui.scroll);
  }, [drawn, ui.scroll]);
  useEffect(() => {
    if (!drawn) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setUi({ scroll: Math.round(window.scrollY) }));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [drawn, setUi]);

  const open = (id: number) => send({ type: "open", id });
  const openLink = (url: string) => send({ type: "openLink", url });
  const nav = model?.nav ?? { canGoBack: false, pinned: false };
  const bar = {
    canGoBack: nav.canGoBack,
    backLabel: nav.backTo !== undefined ? `Back to #${nav.backTo}` : "Back",
    onBack: () => send({ type: "back" }),
  };
  const shownId = model?.header?.id ?? model?.id;
  const pin = {
    pinned: nav.pinned,
    pinLabel:
      shownId === undefined
        ? nav.pinned
          ? "Unpin: let this item follow what is opened"
          : "Pin: keep this item in its own tab"
        : nav.pinned
          ? `Unpin: let #${shownId} follow what is opened`
          : `Pin: keep #${shownId} in its own tab`,
    onPin: () => send({ type: nav.pinned ? "unpin" : "pin" }),
  };

  if (!model || !drawn || !model.header)
    return (
      <DetailsPageState
        status={model && model.status !== "ready" ? model.status : "loading"}
        {...(model?.id !== undefined
          ? { id: model.id }
          : model?.header
            ? { id: model.header.id }
            : {})}
        {...bar}
        {...pin}
        onAction={(a) => send({ type: a.command === "signIn" ? "signIn" : "reload" })}
      />
    );

  const { header, stateBar, richText, children, fields, track, actions, branches } = model;
  const act = (name: ActionBarName) => {
    if (name === "reload") send({ type: "reload" });
    else if (name === "openWeb") send({ type: "openWeb" });
    else {
      setRunning(name);
      send({ type: "action", action: name });
    }
  };
  const hasActions =
    actions.primary !== undefined || actions.checkout !== undefined || actions.more.length > 0;
  return (
    <DetailsLayout
      {...bar}
      {...pin}
      header={
        <div className="head-stack">
          <DetailsHeader
            header={header}
            onOpen={open}
            onOpenWeb={() => send({ type: "openWeb" })}
            onOpenLink={openLink}
          />
          {stateBar ? (
            <StateBar
              states={stateBar.states}
              {...(header ? { id: header.id } : {})}
              {...(stateBar.writing !== undefined ? { writing: stateBar.writing } : {})}
              {...(stateBar.refused !== undefined ? { refused: stateBar.refused } : {})}
              {...(stateBar.conflict ? { conflict: true } : {})}
              onReload={() => send({ type: "reload" })}
              onMove={(to) => {
                if (model.rev !== undefined) send({ type: "moveState", to, rev: model.rev });
              }}
            />
          ) : null}
          {track ? (
            <section className="next-box" aria-label="Next step">
              <Track track={track} density="wide" />
              {hasActions ? (
                <div className="next-box-actions">
                  <ActionBar
                    actions={actions}
                    {...(running ? { running } : {})}
                    {...(branches.some((b) => b.checkedOut) ? { checkedOut: true } : {})}
                    onAction={act}
                  />
                </div>
              ) : null}
            </section>
          ) : hasActions ? (
            // Not listed: no track, only the ⋯ menu (Reload, See in Azure DevOps).
            <div className="next-bar">
              <ActionBar actions={actions} onAction={act} />
            </div>
          ) : null}
        </div>
      }
      side={
        <>
          <BeforeCompletion items={model.beforeCompletion.items} onOpen={open} />
          <DependencyList
            predecessors={model.dependencies.predecessors}
            successors={model.dependencies.successors}
            onOpen={open}
          />
          {fields.groups.length > 0 || fields.more.length > 0 ? (
            <FieldList
              fields={fields}
              expanded={ui.moreFields === true}
              onExpandedChange={(moreFields) => setUi({ moreFields })}
            />
          ) : null}
        </>
      }
    >
      <div className="main-stack">
        {richText.map((r) => (
          <RichText
            key={r.label}
            {...r}
            initiallyExpanded={ui.folds[r.label] === true}
            onExpandedChange={(open) => setUi((u) => ({ folds: { ...u.folds, [r.label]: open } }))}
            onOpenLink={openLink}
          />
        ))}
        {branches.length > 0 ? (
          <section className="children" aria-labelledby="details-branches-heading">
            <h2 id="details-branches-heading" className="children-h2">
              Branches
              <span className="children-count">{branches.length}</span>
            </h2>
            <BranchList branches={branches} />
          </section>
        ) : null}
        {children.rows.length > 0 ? (
          <section className="children" aria-labelledby="details-children-heading">
            <h2 id="details-children-heading" className="children-h2">
              Children
              <span className="children-count">{children.rows.length}</span>
            </h2>
            <ul className="children-list">
              {children.rows.map((c) => (
                <li key={c.id} className="children-row">
                  <TypeMarker
                    type={{
                      name: c.type,
                      color: c.typeColor ?? "var(--fg-muted)",
                      icon: c.typeIcon ?? "",
                    }}
                    size="sm"
                  />
                  <span className="children-id">#{c.id}</span>
                  <button type="button" className="children-title" onClick={() => open(c.id)}>
                    {c.title}
                  </button>
                  {c.assignee ? <Avatar name={c.assignee} size="sm" /> : null}
                  <span className="children-state">
                    <StateMarker
                      ringOnly
                      size="sm"
                      state={{
                        name: c.state,
                        category: (c.category as Category | undefined) ?? "Unknown",
                        ...(c.stateColor ? { color: c.stateColor } : {}),
                      }}
                    />
                    {c.state}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </DetailsLayout>
  );
}
