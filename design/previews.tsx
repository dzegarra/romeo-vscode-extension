// One preview per component: what its Boards UI page shows. The design system mounts
// `BoardsUI.Previews.<Name>` in the component's preview.html; the previews use the tokens of the
// design system's own theme switch (no Theme wrapper).

import type { CSSProperties, ReactNode } from "react";
import * as C from "../src/webview/components/index.ts";
import {
  BANNERS,
  CONTEXT_CARD,
  CUSTOM,
  NEW,
  S,
  SCRUM,
  SCRUM_24,
  T,
  UNKNOWN_CARD,
  VIEW_STATES,
} from "./data.ts";

export interface PreviewSpec {
  render: () => ReactNode;
}

const col = (gap: number, children: ReactNode, extra: CSSProperties = {}) => (
  <div style={{ display: "flex", flexDirection: "column", gap, padding: 12, ...extra }}>
    {children}
  </div>
);
const row = (children: ReactNode) => (
  <div style={{ display: "flex", gap: 10, padding: 12, alignItems: "center", flexWrap: "wrap" }}>
    {children}
  </div>
);
const tree = (children: ReactNode) => (
  <C.SidebarView>
    <C.SprintTree>{children}</C.SprintTree>
  </C.SidebarView>
);
const list = (children: ReactNode) => (
  <ul
    style={{
      listStyle: "none",
      margin: 0,
      padding: 0,
      display: "flex",
      flexDirection: "column",
      gap: 10,
    }}
  >
    {children}
  </ul>
);

const scrum = SCRUM.groups[0]!;

export const PREVIEWS: Record<string, PreviewSpec> = {
  Button: {
    render: () =>
      col(
        8,
        <>
          <C.Button variant="primary" block>
            Sign in
          </C.Button>
          <C.Button block>Open settings</C.Button>
          <C.Button variant="ghost" block>
            Use a personal access token
          </C.Button>
          <div style={{ display: "flex", gap: 6 }}>
            <C.Button variant="primary" focused>
              Focused
            </C.Button>
            <C.Button variant="icon" icon="refresh" label="Refresh" />
            <C.Button variant="icon" icon="external" label="Open in browser" />
          </div>
        </>,
        { width: 260 },
      ),
  },
  Badge: {
    render: () =>
      row(
        <>
          <C.Badge tone="accent">5 days left</C.Badge>
          <C.Badge icon="calendar">Ended 13 Nov</C.Badge>
          <C.Badge icon="calendar">Starts 23 Nov</C.Badge>
          <C.Badge tone="count">3</C.Badge>
        </>,
      ),
  },
  Avatar: {
    render: () =>
      row(
        <>
          <C.Avatar name="You" />
          <C.Avatar name="User 2" />
          <C.Avatar name="User 3" />
          <C.Avatar />
          <C.Avatar name="You" size="sm" />
          <C.Avatar name="User 2" size="sm" />
        </>,
      ),
  },
  Tooltip: {
    render: () => row(<C.Tooltip>Product Backlog Item 24 · Committed · in progress</C.Tooltip>),
  },
  Progress: {
    render: () => (
      <div style={{ padding: 16, width: 260, display: "flex" }}>
        <C.Progress done={2} inProgress={3} total={7} />
      </div>
    ),
  },
  SidebarView: {
    render: () => (
      <C.SidebarView>
        <C.Banner {...BANNERS.stale} />
        <C.ViewState kind="loading" />
      </C.SidebarView>
    ),
  },
  SprintTree: {
    render: () =>
      tree(
        <>
          <C.SprintGroup
            title="Sprint 2"
            badge="Ended 13 Nov"
            subtitle="2–13 Nov · My Scrum project Team"
            done={1}
            inProgress={2}
            total={6}
            collapsed
          />
          <C.SprintGroup
            title="B Sprint 1"
            badge="5 days left"
            badgeTone="accent"
            subtitle="9–20 Nov · Team B"
            total={2}
            collapsed
          />
        </>,
      ),
  },
  SprintGroup: {
    render: () =>
      tree(
        <>
          <C.SprintGroup
            title="Sprint 3"
            badge="Starts 16 Nov"
            subtitle="16–27 Nov · My Scrum project Team"
          />
          <C.SprintGroup
            title="B Sprint 1"
            badge="5 days left"
            badgeTone="accent"
            subtitle="9–20 Nov · Team B"
            total={2}
          >
            <C.StatusSection category="Proposed" count={1}>
              <C.WorkItemCard {...SCRUM.groups[1]!.cards[0]!} />
            </C.StatusSection>
          </C.SprintGroup>
        </>,
      ),
  },
  SprintGroupHeader: {
    render: () =>
      col(
        12,
        <>
          <C.SprintGroupHeader
            title="Iteration 2"
            badge="5 days left"
            badgeTone="accent"
            subtitle="9–20 Nov · My Agile Project Team, Team C"
            done={2}
            inProgress={2}
            total={4}
          />
          <C.SprintGroupHeader
            title="Sprint 2"
            badge="Ended 13 Nov"
            subtitle="2–13 Nov · next starts 16 Nov · My Scrum project Team"
            done={1}
            inProgress={2}
            total={6}
            collapsed
          />
          <C.SprintGroupHeader
            title="Other items"
            variant="other"
            subtitle="On no backlog of your teams"
            total={3}
          />
        </>,
        { padding: 8 },
      ),
  },
  StatusSection: {
    render: () =>
      tree(
        <>
          <C.StatusSection category="InProgress" count={2} />
          <C.StatusSection category="Proposed" count={3} />
          <C.StatusSection category="Resolved" count={1} />
          <C.StatusSection category="Unknown" count={1} />
        </>,
      ),
  },
  WorkItemCard: {
    render: () =>
      tree(
        list(
          <>
            <C.WorkItemCard {...SCRUM_24} />
            <C.WorkItemCard {...CONTEXT_CARD} selected />
            <C.WorkItemCard {...scrum.cards[2]!} />
            <C.WorkItemCard {...UNKNOWN_CARD} hovered />
          </>,
        ),
      ),
  },
  TaskRow: {
    render: () => (
      <ul style={{ listStyle: "none", margin: 0, padding: 4, background: "var(--sunken)" }}>
        {SCRUM_24.tasks!.map((t, i) => (
          <C.TaskRow key={t.id} {...t} focused={i === 1} />
        ))}
      </ul>
    ),
  },
  ClosedRow: {
    render: () =>
      tree(
        <>
          <C.ClosedRow count={3} />
          <C.ClosedRow count={1} expanded>
            <C.WorkItemCard {...scrum.closed[0]!} />
          </C.ClosedRow>
        </>,
      ),
  },
  TypeMarker: {
    render: () => row(Object.values(T).map((t) => <C.TypeMarker key={t.name} type={t} />)),
  },
  StateMarker: {
    render: () =>
      col(
        8,
        [
          NEW,
          S("Committed", "InProgress", "#007acc"),
          S("In Review", "InProgress", "#8a2be2"),
          S("Resolved", "Resolved", "#ff9d00"),
          S("Done", "Completed", "#339933"),
          S("Removed", "Removed", "#888888"),
          S("Resolved", "Unknown"),
        ].map((s) => <C.StateMarker key={s.name + s.category} state={s} />),
      ),
  },
  Marker: {
    render: () =>
      col(
        6,
        <>
          <C.Marker kind="notAssigned" assignee="User 2" />
          <C.Marker kind="waiting" ids={[16, 17]} />
          <C.Marker kind="hasDuplicates" ids={[29]} />
          <C.Marker kind="duplicateOf" ids={[40]} />
          <C.Marker kind="notOnBoard" text="On no sprint board: Team B did not select Sprint 2" />
        </>,
        { alignItems: "flex-start" },
      ),
  },
  WaitingTooltip: {
    render: () => row(<C.WaitingTooltip predecessors={CONTEXT_CARD.predecessors!} />),
  },
  Breadcrumb: {
    render: () =>
      col(
        10,
        <>
          {[SCRUM_24.breadcrumb!, CUSTOM.groups[0]!.cards[0]!.breadcrumb!].map((b, i) => (
            <C.Breadcrumb key={i} items={b} />
          ))}
        </>,
        { width: 300 },
      ),
  },
  Banner: {
    render: () =>
      col(
        8,
        <>
          <C.Banner {...BANNERS.throttled} />
          <C.Banner {...BANNERS.stale} />
        </>,
        { padding: 8 },
      ),
  },
  ViewState: {
    render: () => (
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ width: 300 }}>
          <C.ViewState
            kind="signIn"
            {...VIEW_STATES.signIn}
            actions={[...VIEW_STATES.signIn.actions]}
            focusFirst
          />
        </div>
        <div style={{ width: 300 }}>
          <C.ViewState
            kind="identityNotAccepted"
            {...VIEW_STATES.identityNotAccepted}
            actions={[...VIEW_STATES.identityNotAccepted.actions]}
          />
        </div>
      </div>
    ),
  },
};

/** Each preview as a component, for `BoardsUI.Previews.<Name>`. */
export const Previews: Record<string, () => ReactNode> = Object.fromEntries(
  Object.entries(PREVIEWS).map(([k, v]) => [k, () => v.render()]),
);
