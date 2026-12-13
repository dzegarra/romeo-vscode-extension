import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Button,
  RefreshButton,
  SidebarTabs,
  StructureMark,
  StructureMatrix,
  TeamLinksMenu,
  ViewState,
} from "../components";
import { Glyph } from "../components/icons.tsx";
import { hidePast } from "../../core/structure/iterations.ts";
import { onlyHints } from "../../core/structure/rows.ts";
import type { MarkKind, StructureModel, TeamColumn } from "../../core/structure/model.ts";
import type {
  StructureHostMessage,
  StructureLinkTarget,
  StructureMessage,
} from "../structureProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { createPageStore, RenderCount, type PageStore } from "../pageStore.ts";

// The project-structure page (049): a toolbar (tabs, Refresh, "Show past"), a legend and the
// matrix of the open tab. The tab, "Show past" and the folded rows live in the webview state.

const send = (m: StructureMessage): void => vsCodeApi().postMessage(m);

type TabId = "iterations" | "areas";
const TABS = (["iterations", "areas"] as const).map((id) => {
  const label = id === "iterations" ? "Iterations" : "Areas";
  return { id, label, highlight: false, accessibleLabel: label };
});

interface Connection {
  signedIn: boolean;
  project?: string;
}

interface LegendItem {
  kinds: MarkKind[];
  text: string;
  end?: boolean;
}
const LEGENDS: Record<TabId, LegendItem[]> = {
  iterations: [
    { kinds: ["selected"], text: "Follows this sprint" },
    { kinds: ["selected", "current"], text: "Current sprint" },
    { kinds: ["backlog"], text: "Backlog iteration" },
    { kinds: ["default"], text: "Default iteration" },
  ],
  areas: [
    { kinds: ["ownsWithChildren"], text: "With sub-areas" },
    { kinds: ["ownsOnly"], text: "This area only" },
    { kinds: ["inherited"], text: "From a parent", end: true },
    { kinds: ["default"], text: "Default area" },
  ],
};

function Legend({ tab }: { tab: TabId }) {
  return (
    <ul className="st-legend" aria-label="Legend">
      {LEGENDS[tab].map((l) => (
        <li key={l.text}>
          <span className="st-key">
            <StructureMark kinds={l.kinds} label="" {...(l.end ? { end: true } : {})} />
          </span>
          {l.text}
        </li>
      ))}
    </ul>
  );
}

/** The matrix while the first read runs: the tree and the header row as grey bars. */
function Skeleton() {
  const depths = [0, 1, 1, 0, 1, 1];
  return (
    <div className="st-skel" role="status" aria-label="Loading teams, areas and iterations">
      <div className="st-skel-head">
        <span className="st-bar st-bar-1" />
      </div>
      {[0, 1, 2, 3, 4].map((w) => (
        <div key={w} className="st-skel-head">
          <span className={`st-bar st-bar-${(w % 4) + 1}`} />
        </div>
      ))}
      {depths.map((depth, i) => (
        <SkeletonRow key={i} depth={depth} seed={i} />
      ))}
    </div>
  );
}
function SkeletonRow({ depth, seed }: { depth: number; seed: number }) {
  return (
    <>
      <div className={`st-skel-tree st-ind-${depth}`}>
        <span className={`st-bar st-bar-${seed}`} />
      </div>
      {[0, 1, 2, 3, 4].map((c) => (
        <div key={c} className="st-skel-cell">
          {(seed + c) % 3 === 0 ? <span className="st-pill" /> : null}
        </div>
      ))}
    </>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="st-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

const unreadable = (teams: readonly TeamColumn[]) =>
  teams.filter((t) => t.status === "unreadable").map((t) => t.name);

/** `initialTab`, `initialShowPast`: what the page starts with (stories). */
export function App(
  props: { initialTab?: TabId; initialShowPast?: boolean; initialOnlyHints?: boolean } = {},
) {
  const [page] = useState(() => createPageStore<StructureModel>((m) => vsCodeApi().postMessage(m)));
  return (
    <RenderCount id="StructureView">
      <StructurePage {...props} page={page} />
    </RenderCount>
  );
}

function StructurePage({
  initialTab = "iterations",
  initialShowPast = false,
  initialOnlyHints = false,
  page,
}: {
  initialTab?: TabId;
  initialShowPast?: boolean;
  initialOnlyHints?: boolean;
  page: PageStore<StructureModel>;
}) {
  const model = page.usePage((m) => m);
  const [conn, setConn] = useState<Connection | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const [teamColours, setTeamColours] = useState(true);
  const [state, update] = useVsCodeState<{
    tab: TabId;
    showPast: boolean;
    onlyHints: boolean;
    foldedIterations: string[];
    foldedAreas: string[];
  }>({
    tab: initialTab,
    showPast: initialShowPast,
    onlyHints: initialOnlyHints,
    foldedIterations: [],
    foldedAreas: [],
  });

  useHostMessages(
    useCallback(
      (data: unknown) => {
        if (page.receive(data)) return;
        const m = data as StructureHostMessage | undefined;
        if (m?.type === "connection")
          setConn({ signedIn: m.signedIn, ...(m.project ? { project: m.project } : {}) });
        else if (m?.type === "refreshing") setRefreshing(m.on);
        else if (m?.type === "settings") setTeamColours(m.teamColours);
      },
      [page],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
  }, []);

  const tab = state.tab;
  const section = model ? (tab === "iterations" ? model.iterations : model.areas) : undefined;
  const rows = useMemo(() => {
    if (!section) return [];
    const shown = tab === "iterations" && !state.showPast ? hidePast(section.rows) : section.rows;
    return state.onlyHints ? onlyHints(shown) : shown;
  }, [section, tab, state.showPast, state.onlyHints]);
  const foldedList = tab === "iterations" ? state.foldedIterations : state.foldedAreas;
  const folded = useMemo(() => new Set(foldedList), [foldedList]);

  if (conn && !conn.signedIn)
    return (
      <main className="st-screen">
        <div className="st-state">
          <ViewState
            kind="signIn"
            actions={[{ label: "Sign in", variant: "primary", command: "signIn" }]}
          />
        </div>
      </main>
    );
  if (conn && !conn.project)
    return (
      <main className="st-screen">
        <div className="st-state">
          <ViewState kind="noProject" />
        </div>
      </main>
    );

  const link = (target: StructureLinkTarget, teamId?: string) =>
    send({ type: "openLink", target, ...(teamId ? { teamId } : {}) });
  const loading = !model || section?.state === "loading";
  const noTeams = model !== undefined && model.teams.length === 0 && !loading;
  const failed = model ? unreadable(model.teams) : [];

  let body: ReactNode;
  if (loading) body = <Skeleton />;
  else if (noTeams)
    body = (
      <div className="st-state">
        <ViewState
          kind="noTeam"
          title="This project has no teams"
          text="Create a team in Azure DevOps, then refresh."
          actions={[{ label: "Project settings", variant: "secondary" }]}
          onAction={() => link("projectIterations")}
        />
      </div>
    );
  else if (section?.state === "error")
    body = (
      <div className="st-state">
        <ViewState kind="error" title="Could not be read" text="Refresh to try again." />
      </div>
    );
  else if (model)
    body = (
      <StructureMatrix
        rows={rows}
        teams={model.teams}
        corner={tab === "iterations" ? "Iteration" : "Area"}
        mode={tab}
        teamColours={teamColours}
        headerMenu={(team) => (
          <TeamLinksMenu
            teamName={team.name}
            items={[
              {
                text: "Open team iterations in Azure DevOps",
                onPick: () => link("teamIterations", team.id),
              },
              { text: "Open team areas in Azure DevOps", onPick: () => link("teamAreas", team.id) },
            ]}
          />
        )}
        folded={folded}
        onToggle={(key, now) =>
          update((c) => {
            const list = tab === "iterations" ? c.foldedIterations : c.foldedAreas;
            const next = now ? [...list, key] : list.filter((k) => k !== key);
            return tab === "iterations" ? { foldedIterations: next } : { foldedAreas: next };
          })
        }
      />
    );

  return (
    <main className="st-screen">
      <div className="st-top">
        <div className="st-tabs">
          <SidebarTabs
            tabs={TABS}
            selected={tab}
            onSelect={(id) => update({ tab: id as TabId })}
            idPrefix="structure"
          />
        </div>
        <span className="st-sp" />
        <RefreshButton
          busy={refreshing || loading}
          label="Refresh"
          onRefresh={() => send({ type: "refresh" })}
        />
      </div>
      {noTeams ? null : (
        <>
          <div className="st-tools">
            {tab === "iterations" ? (
              <Toggle
                label="Show past"
                checked={state.showPast}
                onChange={(showPast) => update({ showPast })}
              />
            ) : null}
            <Toggle
              label="Only rows with a hint"
              checked={state.onlyHints}
              onChange={(v) => update({ onlyHints: v })}
            />
            <span className="st-sp" />
            <span className="st-link">
              <Button
                variant="ghost"
                icon="external"
                onClick={() => link(tab === "iterations" ? "projectIterations" : "projectAreas")}
              >
                {tab === "iterations"
                  ? "Open iterations in Azure DevOps"
                  : "Open areas in Azure DevOps"}
              </Button>
            </span>
          </div>
          <Legend tab={tab} />
          {tab === "areas" && model && !model.areas.teamFieldIsArea ? (
            <p className="st-quiet">
              The team field isn’t the area path, so which team owns which area isn’t shown.
            </p>
          ) : null}
          {failed.length > 0 ? (
            <p className="st-note" role="status">
              <Glyph name="alert" size={12} />
              <span>
                Couldn’t read {failed.join(", ")}. “No team” labels stay hidden until every team can
                be read.
              </span>
            </p>
          ) : null}
        </>
      )}
      <div className="st-body">{body}</div>
    </main>
  );
}
