import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Badge,
  Fold,
  RefreshButton,
  SearchBox,
  StateMarker,
  TypeMarker,
  ViewState,
} from "../components";
import { normalise } from "../../core/glossary/search.ts";
import { filterBoards, filterFields, filterTags, filterTypes } from "../../core/glossary/search.ts";
import type {
  BoardBlock,
  GlossaryField,
  GlossaryHostMessage,
  GlossaryMessage,
  GlossaryModel,
  GlossaryType,
} from "../glossaryProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { createPageStore, RenderCount, type PageStore } from "../pageStore.ts";

// The Glossary page (030): a header (project, search, refresh, status line) over four folded
// sections. This is the shell: the sections show their loading and empty states; their content
// comes with the stories of the spec. The page keeps its fold state with `vscode.setState`.

const send = (m: GlossaryMessage): void => vsCodeApi().postMessage(m);

type SectionId = "fields" | "types" | "boards" | "tags" | "teams";
const SECTIONS: { id: SectionId; title: string }[] = [
  { id: "fields", title: "Fields" },
  { id: "types", title: "Types" },
  { id: "boards", title: "Board columns" },
  { id: "tags", title: "Tags" },
  { id: "teams", title: "Teams" },
];

interface Connection {
  signedIn: boolean;
  project?: string;
}

const NO_MATCH = <p className="gl-note">No match</p>;

/** A picklist row with readable values unfolds to show them; while searching, a value match shows it open. */
function FieldRow({ f, query }: { f: GlossaryField; query: string }) {
  const values = f.values ?? [];
  const q = normalise(query);
  const matches = q !== "" && values.some((v) => normalise(v).includes(q));
  const [open, setOpen] = useState(false);
  const shown = open || matches;
  return (
    <>
      <tr>
        <td>{f.label}</td>
        <td>
          <CopyName text={f.referenceName} />
        </td>
        <td>
          {f.picklist ? `${f.kind} (list)` : f.kind}
          {values.length > 0 ? (
            <button
              type="button"
              className="gl-link gl-unfold"
              aria-expanded={shown}
              onClick={() => setOpen(!shown)}
            >
              {shown ? "▾" : "▸"} Values
            </button>
          ) : null}
        </td>
        <td>{f.required ? "Required" : ""}</td>
      </tr>
      {shown && values.length > 0 ? (
        <tr className="gl-values-row">
          <td colSpan={4}>
            <ul className="gl-chips" aria-label={`Values of ${f.label}`}>
              {values.map((v) => (
                <li key={v}>
                  <CopyName text={v} title="Copy the value" />
                </li>
              ))}
            </ul>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function fieldsTable(items: GlossaryField[], query = ""): ReactNode {
  let group: string | undefined;
  const rows: ReactNode[] = [];
  for (const f of items) {
    if (f.group !== group) {
      group = f.group;
      if (group !== undefined)
        rows.push(
          <tr key={`g:${group}`} className="gl-group">
            <th colSpan={4} scope="colgroup">
              {group}
            </th>
          </tr>,
        );
    }
    rows.push(<FieldRow key={f.referenceName} f={f} query={query} />);
  }
  return (
    <table className="gl-table gl-fields">
      <thead>
        <tr>
          <th scope="col">Label</th>
          <th scope="col">Reference name</th>
          <th scope="col">Kind</th>
          <th scope="col">Required</th>
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
  );
}

/** While searching: the matches of every loaded type, grouped by type. */
function searchFieldsBody(model: GlossaryModel, query: string): ReactNode {
  const types = model.types.state === "ready" ? model.types.items : [];
  const byType: Record<string, GlossaryField[]> = {};
  let loading = false;
  for (const t of types) {
    const s = model.fields[t.name];
    if (s?.state === "ready") byType[t.name] = s.items;
    else if (!s || s.state === "loading") loading = true;
  }
  const found = filterFields(query, byType);
  const names = types.map((t) => t.name).filter((n) => found[n]);
  return (
    <>
      {loading ? <p className="gl-note">Loading fields of all types…</p> : null}
      {names.map((n) => (
        <div key={n} className="gl-board">
          <h3 className="gl-subheading">{n}</h3>
          {fieldsTable(found[n]!, query)}
        </div>
      ))}
      {names.length === 0 && !loading ? NO_MATCH : null}
    </>
  );
}

function fieldsBody(model: GlossaryModel, query: string): ReactNode {
  const types = model.types.state === "ready" ? model.types.items : [];
  if (model.types.state === "loading") return <p className="gl-note">Loading…</p>;
  if (model.types.state === "error") return <p className="gl-note gl-error">Could not be read.</p>;
  if (query.trim() !== "") return searchFieldsBody(model, query);
  const chosen = model.chosen ?? types[0]?.name;
  const section = chosen !== undefined ? model.fields[chosen] : undefined;
  let body: ReactNode;
  if (!section || section.state === "loading") body = <p className="gl-note">Loading…</p>;
  else if (section.state === "error")
    body = <p className="gl-note gl-error">Fields could not be read.</p>;
  else if (section.items.length === 0) body = <p className="gl-note">No fields.</p>;
  else body = fieldsTable(section.items);
  return (
    <>
      <label className="gl-pick">
        <span>Type</span>
        <select value={chosen} onChange={(e) => send({ type: "pickType", name: e.target.value })}>
          {types.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name}
              {t.disabled ? " (disabled)" : t.hidden ? " (hidden)" : ""}
            </option>
          ))}
        </select>
      </label>
      {body}
    </>
  );
}

function CopyName({ text, title = "Copy the reference name" }: { text: string; title?: string }) {
  return (
    <span
      className="gl-ref"
      role="button"
      tabIndex={0}
      title={title}
      onClick={() => send({ type: "copy", text })}
      onKeyDown={(e) => {
        if (e.key === "Enter") send({ type: "copy", text });
      }}
    >
      {text}
    </span>
  );
}

const MUTED = "var(--fg-muted)";

function typesBody(items: GlossaryType[], searching: boolean): ReactNode {
  if (items.length === 0) return searching ? NO_MATCH : <p className="gl-note">No types.</p>;
  return (
    <table className="gl-table">
      <thead>
        <tr>
          <th scope="col">Type</th>
          <th scope="col">Level</th>
          <th scope="col">States</th>
        </tr>
      </thead>
      <tbody>
        {items.map((t) => (
          <tr key={t.name}>
            <td>
              <span className="gl-name">
                <TypeMarker
                  size="sm"
                  type={{ name: t.name, color: t.color ?? MUTED, icon: t.icon ?? "" }}
                />
                {t.name}
                {t.disabled ? <Badge>Disabled</Badge> : t.hidden ? <Badge>Hidden</Badge> : null}
              </span>
              {t.referenceName ? (
                <div>
                  <CopyName text={t.referenceName} />
                </div>
              ) : null}
            </td>
            <td>{t.level ?? ""}</td>
            <td>
              <ul className="gl-list">
                {t.states.map((st) => (
                  <li key={st.name} className="gl-name">
                    <StateMarker
                      size="sm"
                      state={{ name: st.name, category: st.category, color: st.color ?? MUTED }}
                    />
                    {st.name}
                    <span className="gl-sub">{st.category}</span>
                  </li>
                ))}
              </ul>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function tagsBody(items: string[], searching: boolean): ReactNode {
  if (items.length === 0)
    return searching ? NO_MATCH : <p className="gl-note">No tags in this project</p>;
  return (
    <ul className="gl-chips" aria-label="Tags">
      {items.map((t) => (
        <li key={t}>
          <CopyName text={t} title="Copy the tag" />
        </li>
      ))}
    </ul>
  );
}

function teamsBody(items: string[], searching: boolean): ReactNode {
  if (items.length === 0) return searching ? NO_MATCH : <p className="gl-note">No teams.</p>;
  return (
    <>
      <p className="gl-note">
        The names to use in <code>romeo-azdo.teams.colors</code>.
      </p>
      <ul className="gl-chips" aria-label="Teams">
        {items.map((t) => (
          <li key={t}>
            <CopyName text={t} title="Copy the team name" />
          </li>
        ))}
      </ul>
    </>
  );
}

const KIND_LABEL = { incoming: "Incoming", inProgress: "In progress", outgoing: "Outgoing" };

function boardsBody(items: BoardBlock[], searching: boolean): ReactNode {
  if (items.length === 0) return searching ? NO_MATCH : <p className="gl-note">No boards.</p>;
  const teams: string[] = [];
  for (const b of items) if (!teams.includes(b.team)) teams.push(b.team);
  return (
    <>
      {teams.map((team) => (
        <div key={team} className="gl-team">
          <h3 className="gl-subheading">{team}</h3>
          {items
            .filter((b) => b.team === team)
            .map((b) =>
              b.error ? (
                <p key={b.board} className="gl-note gl-error">
                  Boards could not be read.
                </p>
              ) : (
                <div key={b.board} className="gl-board">
                  <h4 className="gl-subheading">{b.board}</h4>
                  <table className="gl-table">
                    <thead>
                      <tr>
                        <th scope="col">Column</th>
                        <th scope="col">Kind</th>
                        <th scope="col">States by type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(b.columns ?? []).map((c) => (
                        <tr key={c.name}>
                          <td>
                            <span className="gl-name">
                              <CopyName text={c.name} />
                              {c.split ? <Badge>Split</Badge> : null}
                            </span>
                          </td>
                          <td>{KIND_LABEL[c.kind]}</td>
                          <td>
                            <ul className="gl-list">
                              {Object.entries(c.states).map(([type, state]) => (
                                <li key={type}>
                                  {type}: {state}
                                </li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ),
            )}
        </div>
      ))}
    </>
  );
}

function sectionBody(id: SectionId, model: GlossaryModel, query: string): ReactNode {
  if (id === "fields") return fieldsBody(model, query);
  const searching = query.trim() !== "";
  const s = model[id];
  if (s.state === "loading") return <p className="gl-note">Loading…</p>;
  if (s.state === "error") return <p className="gl-note gl-error">Could not be read.</p>;
  if (s.state === "noTeams")
    return (
      <p className="gl-note">
        {id === "teams" ? "Choose teams to see their names." : "Choose teams to see their boards."}{" "}
        <button type="button" className="gl-link" onClick={() => send({ type: "chooseTeams" })}>
          Choose teams…
        </button>
      </p>
    );
  if (id === "types")
    return typesBody(filterTypes(query, (s as { items: GlossaryType[] }).items ?? []), searching);
  if (id === "boards")
    return boardsBody(filterBoards(query, (s as { items: BoardBlock[] }).items ?? []), searching);
  if (id === "teams")
    return teamsBody(filterTags(query, (s as { items: string[] }).items ?? []), searching);
  return tagsBody(filterTags(query, (s as { items: string[] }).items ?? []), searching);
}

/** `initialQuery`: the search text the page starts with (stories). */
export function App(props: { initialQuery?: string } = {}) {
  const [page] = useState(() => createPageStore<GlossaryModel>((m) => vsCodeApi().postMessage(m)));
  return (
    <RenderCount id="GlossaryView">
      <GlossaryPage {...props} page={page} />
    </RenderCount>
  );
}

function GlossaryPage({
  initialQuery = "",
  page,
}: {
  initialQuery?: string;
  page: PageStore<GlossaryModel>;
}) {
  const model = page.usePage((m) => m);
  const [conn, setConn] = useState<Connection | undefined>();
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState(initialQuery);
  const [state, update] = useVsCodeState<{ folded: SectionId[] }>({ folded: [] });

  useHostMessages(
    useCallback(
      (data: unknown) => {
        if (page.receive(data)) return;
        const m = data as GlossaryHostMessage | undefined;
        if (m?.type === "connection")
          setConn({ signedIn: m.signedIn, ...(m.project ? { project: m.project } : {}) });
        else if (m?.type === "copied") setStatus(`Copied ${m.text}`);
      },
      [page],
    ),
  );
  useEffect(() => {
    send({ type: "ready" });
  }, []);

  const searching = query.trim() !== "";
  useEffect(() => {
    if (searching) send({ type: "loadAllTypes" });
  }, [searching]);

  if (conn && !conn.signedIn)
    return (
      <main className="gl-screen">
        <ViewState
          kind="signIn"
          actions={[{ label: "Sign in", variant: "primary", command: "signIn" }]}
          onAction={() => send({ type: "signIn" })}
        />
      </main>
    );
  if (conn && !conn.project)
    return (
      <main className="gl-screen">
        <ViewState
          kind="noProject"
          actions={[{ label: "Choose project…", variant: "primary", command: "chooseProject" }]}
          onAction={() => send({ type: "chooseProject" })}
        />
      </main>
    );
  if (!model) {
    return (
      <main className="gl-screen">
        <ViewState kind="loading" loadingLabel="Loading the glossary" />
      </main>
    );
  }

  const busy = [model.types, model.tags, model.boards, model.teams].some(
    (s) => s.state === "loading",
  );
  return (
    <main className="gl-screen">
      <header className="gl-head">
        <h1 className="gl-title">{model.project}</h1>
        <div className="gl-search">
          <SearchBox value={query} onChange={setQuery} placeholders={["repro", "Code review"]} />
        </div>
        <RefreshButton busy={busy} onRefresh={() => send({ type: "refresh" })} />
        <p className="gl-status" role="status">
          {status}
        </p>
      </header>
      {SECTIONS.map(({ id, title }) => {
        const open = !state.folded.includes(id);
        return (
          <section key={id} className="gl-section">
            <h2 className="gl-heading">
              <button
                type="button"
                className="gl-toggle"
                aria-expanded={open}
                onClick={() =>
                  update((c) => ({
                    folded: open ? [...c.folded, id] : c.folded.filter((f) => f !== id),
                  }))
                }
              >
                {open ? "▾" : "▸"} {title}
              </button>
            </h2>
            <Fold open={open}>{sectionBody(id, model, query)}</Fold>
          </section>
        );
      })}
    </main>
  );
}
