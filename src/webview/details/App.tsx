import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActionBar,
  ActivityList,
  AddTaskRow,
  Avatar,
  BeforeCompletion,
  BranchSection,
  DependencyList,
  DetailsHeader,
  DetailsLayout,
  DetailsPageState,
  DetailsTaskRow,
  FieldList,
  RichText,
  StateBar,
  StateMarker,
  TaskList,
  TrackSteps,
  TypeMarker,
} from "../components/index.ts";
import type { ActionBarName } from "../components/ActionBar/ActionBar.tsx";
import type { ActivityFilter } from "../components/index.ts";
import type { Category } from "../components/types.ts";
import type { DetailsActionName, DetailsMessage, DetailsViewModel } from "../detailsProtocol.ts";
import { useNarrow } from "../useNarrow.ts";
import { AvatarProvider, useAvatarStore, type AvatarStore } from "../avatars.tsx";
import { markMenuTargets } from "../contextMenu.ts";
import { menuFlagsOf, type MenuFlagsMap } from "../menuFlagsMessage.ts";
import { MenuFlagsContext } from "../components/Popover/menuFlagsContext.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { createPageStore, RenderCount, type PageStore } from "../pageStore.ts";

/** What the page keeps while it is hidden: where it was scrolled and which texts were unfolded. */
export interface UiState {
  scroll: number;
  /** Unfolded rich texts by label. */
  folds: Record<string, boolean>;
  /** "Show N more fields" of the Details box is unfolded. */
  moreFields?: boolean;
  /** The Activity chip and Show all, for the item `id` (another item starts from All and five). */
  activity?: { id: number; kind: ActivityFilter; all: boolean };
}

const send = (m: DetailsMessage): void => vsCodeApi().postMessage(m);

// The details page (012): it draws the view model the host posts and keeps only what the reader
// did with the page (scroll, folds) in the webview state. The parts of the later stories (track,
// actions, branches, before completion, dependencies, activity) are drawn when their models fill in.

export function App() {
  const avatars = useAvatarStore();
  const [page] = useState(() =>
    createPageStore<DetailsViewModel>((m) => vsCodeApi().postMessage(m)),
  );
  return (
    <AvatarProvider store={avatars}>
      <RenderCount id="DetailsView">
        <AppBody avatars={avatars} page={page} />
      </RenderCount>
    </AvatarProvider>
  );
}

function AppBody({ avatars, page }: { avatars: AvatarStore; page: PageStore<DetailsViewModel> }) {
  const model = page.usePage((m) => m);
  /** What the host knows of each target, for the right-click menu (017). */
  const [menuFlags, setMenuFlags] = useState<MenuFlagsMap>({});
  const [ui, setUi] = useVsCodeState<UiState>({ scroll: 0, folds: {} });
  const restored = useRef(false);
  // The panel's width decides which action buttons stay in the header (013 FR-002).
  const [panelRef, narrow] = useNarrow();
  // The action in progress: it stays until the host posts the next state.
  const [running, setRunning] = useState<DetailsActionName | undefined>();

  useHostMessages(
    useCallback(
      (data: unknown) => {
        if (avatars.receive(data)) return;
        if (page.receive(data)) {
          // The action in progress stays until the host posts the next model.
          if ((data as { type?: unknown } | null)?.type === "model") setRunning(undefined);
          return;
        }
        const flags = menuFlagsOf(data);
        if (flags) {
          setMenuFlags(flags);
          return;
        }
      },
      [avatars, page],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
  }, []);
  // The targets drawn now get their menu context (017; the components write what identifies them).
  useEffect(() => markMenuTargets(document.body, menuFlags));

  const drawn = model?.status === "ready" && model.header !== undefined;

  // The activity is read when its section scrolls into view: one `activityVisible` per item.
  const activityBox = useRef<HTMLElement>(null);
  const askedFor = useRef<number | undefined>(undefined);
  const itemId = model?.header?.id;
  const activityState = model?.activity.state;
  useEffect(() => {
    const box = activityBox.current;
    if (!drawn || itemId === undefined || activityState !== "notLoaded" || !box) return;
    if (askedFor.current === itemId) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      askedFor.current = itemId;
      send({ type: "activityVisible" });
      observer.disconnect();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [drawn, itemId, activityState]);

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

  const { header, stateBar, richText, children, fields, track, actions, activity } = model;
  const branches = model.branches.rows;
  const mine = ui.activity?.id === header.id ? ui.activity : undefined;
  const taskRows = children.mode === "tasks" ? children.rows : [];
  const taskDone = taskRows.filter((r) => r.category === "Completed").length;
  // One write at a time: the other task rows and the Add task row wait.
  const taskBusy = taskRows.some((r) => r.writing !== undefined) || children.adding !== undefined;
  const act = (name: ActionBarName) => {
    if (name === "reload") send({ type: "reload" });
    else if (name === "openWeb") send({ type: "openWeb" });
    else if (name === "allActions") send({ type: "allActions" });
    else {
      setRunning(name);
      send({ type: "action", action: name });
    }
  };
  return (
    <MenuFlagsContext.Provider value={menuFlags}>
      <DetailsLayout
        {...bar}
        {...pin}
        header={
          <div className="head-stack" ref={panelRef}>
            <DetailsHeader
              header={header}
              onOpen={open}
              onOpenWeb={() => send({ type: "openWeb" })}
              onOpenLink={openLink}
              actions={
                <ActionBar
                  actions={actions}
                  narrow={narrow}
                  {...(running ? { running } : {})}
                  {...(branches.some((b) => b.checkedOut) ? { checkedOut: true } : {})}
                  onAction={act}
                />
              }
            />
            {stateBar ? (
              <StateBar
                states={stateBar.states}
                {...(header ? { id: header.id } : {})}
                {...(stateBar.writing !== undefined ? { writing: stateBar.writing } : {})}
                {...(stateBar.refused !== undefined ? { refused: stateBar.refused } : {})}
                {...(stateBar.refusedTo !== undefined ? { refusedTo: stateBar.refusedTo } : {})}
                {...(stateBar.conflict ? { conflict: true } : {})}
                onReload={() => send({ type: "reload" })}
                onMove={(to) => {
                  if (model.rev !== undefined) send({ type: "moveState", to, rev: model.rev });
                }}
              />
            ) : null}
            {track ? (
              <section className="dpanel" aria-labelledby="track-heading">
                <h2 id="track-heading" className="dpanel-title">
                  Track
                </h2>
                <div className="dpanel-body">
                  <TrackSteps track={track} />
                </div>
              </section>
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
              onExpandedChange={(open) =>
                setUi((u) => ({ folds: { ...u.folds, [r.label]: open } }))
              }
              onOpenLink={openLink}
            />
          ))}
          <BranchSection
            branches={branches}
            {...(shownId !== undefined ? { workItem: shownId } : {})}
            canNewBranch={model.branches.canNewBranch}
            creating={running === "newBranch"}
            onNewBranch={() => act("newBranch")}
            onOpenPullRequest={(repoId, branch, prId) =>
              send({
                type: "branchAction",
                action: "openPullRequest",
                repoId,
                branch,
                prId,
              })
            }
            onCreatePullRequest={(repoId, branch) =>
              send({
                type: "branchAction",
                action: "createPullRequest",
                repoId,
                branch,
              })
            }
          />
          {children.mode === "tasks" && (taskRows.length > 0 || children.canAddTask) ? (
            <section className="children" aria-labelledby="details-tasks-heading">
              <h2 id="details-tasks-heading" className="children-h2">
                Tasks
                {taskRows.length > 0 ? (
                  <span className="children-count">
                    {taskDone} of {taskRows.length} done
                  </span>
                ) : null}
              </h2>
              <TaskList>
                {taskRows.map((r) => (
                  <DetailsTaskRow
                    key={r.id}
                    id={r.id}
                    title={r.title}
                    type={{
                      name: r.type,
                      color: r.typeColor ?? "var(--fg-muted)",
                      icon: r.typeIcon ?? "",
                    }}
                    {...(r.menuLevel ? { menuLevel: r.menuLevel } : {})}
                    {...(r.assignee ? { assignee: r.assignee } : {})}
                    {...(r.personKey ? { personKey: r.personKey } : {})}
                    states={r.states ?? []}
                    {...(r.writing !== undefined ? { writing: r.writing } : {})}
                    {...(r.refused !== undefined ? { refused: r.refused } : {})}
                    {...(r.branches?.length ? { branches: r.branches } : {})}
                    {...(r.pullRequests?.length ? { pullRequests: r.pullRequests } : {})}
                    disabled={taskBusy}
                    onOpen={() => open(r.id)}
                    onMove={(to) => {
                      if (r.rev !== undefined)
                        send({ type: "moveState", to, rev: r.rev, id: r.id });
                    }}
                  />
                ))}
                {children.canAddTask ? (
                  <AddTaskRow
                    {...(children.taskType
                      ? {
                          taskType: {
                            name: children.taskType.name,
                            color: children.taskType.color ?? "var(--fg-muted)",
                            icon: children.taskType.icon ?? "",
                          },
                        }
                      : {})}
                    {...(children.adding !== undefined ? { adding: children.adding } : {})}
                    {...(children.addRefused ? { refused: children.addRefused } : {})}
                    onAdd={(title) => send({ type: "addTask", title })}
                  />
                ) : null}
              </TaskList>
            </section>
          ) : null}
          {children.mode === "children" && children.rows.length > 0 ? (
            <section className="children" aria-labelledby="details-children-heading">
              <h2 id="details-children-heading" className="children-h2">
                Children
                <span className="children-count">{children.rows.length}</span>
              </h2>
              <ul className="children-list">
                {children.rows.map((c) => (
                  <li
                    key={c.id}
                    className="children-row"
                    data-id={c.id}
                    data-level={c.menuLevel}
                    data-type-name={c.type}
                  >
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
                    {c.assignee ? (
                      <Avatar name={c.assignee} person={c.personKey} size="sm" />
                    ) : null}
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
          <section
            ref={activityBox}
            className="children activity"
            aria-labelledby="details-activity-heading"
          >
            <h2 id="details-activity-heading" className="children-h2">
              Activity
              {activity.state === "ready" ? (
                <span className="children-count">
                  {activity.events.length} {activity.events.length === 1 ? "event" : "events"}
                </span>
              ) : null}
            </h2>
            <ActivityList
              activity={activity}
              selectedKind={mine?.kind ?? "all"}
              onSelectKind={(kind) =>
                setUi({
                  activity: { id: header.id, kind, all: mine?.all ?? false },
                })
              }
              showAll={mine?.all ?? false}
              onShowAll={() =>
                setUi({
                  activity: {
                    id: header.id,
                    kind: mine?.kind ?? "all",
                    all: true,
                  },
                })
              }
              onOpenLink={openLink}
            />
          </section>
        </div>
      </DetailsLayout>
    </MenuFlagsContext.Provider>
  );
}
