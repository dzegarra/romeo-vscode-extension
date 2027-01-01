import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  Fold,
  RefreshButton,
  SearchField,
  StateMarker,
  TypeMarker,
  ViewState,
} from "../components";
import {
  filterTags,
  filterTypeBlocks,
  searchHints,
  type TypeBlockRows,
} from "../../core/glossary/search.ts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/Table/Table.tsx";
import { statesByCategory } from "../../core/glossary/types.ts";
import type {
  GlossaryField,
  GlossaryHostMessage,
  GlossaryMessage,
  GlossaryModel,
  GlossaryType,
  Section,
} from "../glossaryProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";
import { createPageStore, RenderCount, type PageStore } from "../pageStore.ts";

// The Glossary page (030, 053): a header (project, process, search, refresh, status line) over three
// folded sections: work item types (one foldable block each, with its States and Fields), Tags and
// Teams. Every name a setting takes has a copy button (053/FR-008). Fold state lives in
// `vscode.setState`.

const send = (m: GlossaryMessage): void => vsCodeApi().postMessage(m);

type SectionId = "types" | "tags" | "teams";
const SECTIONS: { id: SectionId; title: string }[] = [
  { id: "types", title: "Work item types" },
  { id: "tags", title: "Tags" },
  { id: "teams", title: "Teams" },
];

interface Connection {
  signedIn: boolean;
  project?: string;
}

const NO_MATCH = <p className="gl-note">No match</p>;
const MUTED = "var(--fg-muted)";

/** A name with the button that copies it. */
function Copyable({ text, label = text }: { text: string; label?: string }) {
  return (
    <span className="gl-copyable">
      <span className="gl-code">{text}</span>
      <Button
        variant="icon"
        compact
        icon="copy"
        label={`Copy ${label}`}
        onClick={() => send({ type: "copy", text })}
      />
    </span>
  );
}

function processLine(p: NonNullable<GlossaryModel["process"]>): string {
  return p.parent ? `Process: ${p.name} (inherits ${p.parent})` : `Process: ${p.name}`;
}

function statesTable(t: GlossaryType, states: GlossaryType["states"]): ReactNode {
  const groups = statesByCategory({ ...t, states });
  if (groups.length === 0)
    return states.length < t.states.length ? null : <p className="gl-note">No states.</p>;
  return (
    <Table className="gl-states">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">State category</TableHead>
          <TableHead scope="col">State name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.flatMap((g) =>
          g.states.map((st, i) => (
            <TableRow key={`${g.category}:${st.name}`}>
              {i === 0 ? (
                <TableHead scope="rowgroup" rowSpan={g.states.length} className="gl-category">
                  <Copyable text={g.category} />
                </TableHead>
              ) : null}
              <TableCell>
                <span className="gl-name">
                  <StateMarker
                    size="sm"
                    ringOnly
                    state={{ name: st.name, category: st.category, color: st.color ?? MUTED }}
                  />
                  <Copyable text={st.name} />
                  {st.categoryOverridden ? (
                    <Badge title="Moved to this category by the setting romeo-azdo.states.categories">
                      Changed by setting
                    </Badge>
                  ) : null}
                </span>
              </TableCell>
            </TableRow>
          )),
        )}
      </TableBody>
    </Table>
  );
}

function fieldsBlock(
  section: Section<GlossaryField[]> | undefined,
  items: GlossaryField[] | undefined,
  searching: boolean,
): ReactNode {
  if (section?.state === "error")
    return <p className="gl-note gl-error">Fields could not be read.</p>;
  if (!section || section.state === "loading" || !items)
    return <p className="gl-note">Loading fields…</p>;
  if (items.length === 0) return searching ? null : <p className="gl-note">No fields.</p>;
  return (
    <Table className="gl-fields">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Label</TableHead>
          <TableHead scope="col">Reference name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((f) => (
          <TableRow key={f.referenceName}>
            <TableCell>{f.label}</TableCell>
            <TableCell>
              <Copyable text={f.referenceName} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function TypeBlock({
  t,
  open,
  toggle,
  rows,
  section,
  searching,
  bug,
}: {
  t: GlossaryType;
  open: boolean;
  toggle: () => void;
  rows: TypeBlockRows;
  section: Section<GlossaryField[]> | undefined;
  searching: boolean;
  bug: boolean;
}) {
  return (
    <div className="gl-block">
      <div className="gl-block-head">
        <Button variant="raw" inline folds={open ? "open" : "closed"} onClick={toggle}>
          <span className="gl-toggle">
            {open ? "▾" : "▸"}{" "}
            <span className="gl-name">
              <TypeMarker
                size="sm"
                type={{ name: t.name, color: t.color ?? MUTED, icon: t.icon ?? "" }}
              />
              {t.name}
            </span>
          </span>
        </Button>
        {t.disabled ? <Badge>Disabled</Badge> : t.hidden ? <Badge>Hidden</Badge> : null}
        <Button
          variant="icon"
          compact
          icon="copy"
          label={`Copy work item type ${t.name}`}
          onClick={() => send({ type: "copy", text: t.name })}
        />
        {t.referenceName ? <Copyable text={t.referenceName} /> : null}
      </div>
      <Fold open={open}>
        <div className="gl-block-body">
          {bug ? (
            <p className="gl-note">
              Its backlog is a team setting (bugs on requirements, on tasks, or off).
            </p>
          ) : null}
          {searching && rows.states.length === 0 ? null : (
            <>
              <h3 className="gl-subheading">States</h3>
              {statesTable(t, rows.states)}
            </>
          )}
          {searching && rows.fields?.length === 0 ? null : (
            <>
              <h3 className="gl-subheading">Fields</h3>
              {fieldsBlock(section, rows.fields, searching)}
            </>
          )}
        </div>
      </Fold>
    </div>
  );
}

function listBody(items: string[], searching: boolean, empty: string, label: string): ReactNode {
  if (items.length === 0) return searching ? NO_MATCH : <p className="gl-note">{empty}</p>;
  return (
    <ul className="gl-lines" aria-label={label}>
      {items.map((t) => (
        <li key={t}>
          <Copyable text={t} />
        </li>
      ))}
    </ul>
  );
}

/** `all`: every team, which Copy all copies even while a search filters the list (FR-007); hidden when no team matches. */
function teamsBody(all: string[], items: string[], searching: boolean): ReactNode {
  return (
    <>
      {all.length > 0 && items.length > 0 ? (
        <div className="gl-actions">
          <Button variant="secondary" onClick={() => send({ type: "copy", text: all.join("\n") })}>
            Copy all
          </Button>
        </div>
      ) : null}
      {listBody(items, searching, "No teams.", "Teams")}
    </>
  );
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
  const [state, update] = useVsCodeState<{ folded: SectionId[]; open: string[] }>({
    folded: [],
    open: [],
  });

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
  const typeNames = model?.types.state === "ready" ? model.types.items.map((t) => t.name) : [];
  // Blocks left unfolded (restored state included) read their rows; the store reads each once.
  const openKey = typeNames.filter((n) => state.open.includes(n)).join("\n");
  useEffect(() => {
    for (const n of openKey === "" ? [] : openKey.split("\n")) send({ type: "loadType", name: n });
  }, [openKey]);
  useEffect(() => {
    if (searching) send({ type: "loadAllTypes" });
  }, [searching]);
  const toggleBlock = (name: string) => {
    const open = state.open.includes(name);
    if (!open) send({ type: "loadType", name });
    update((c) => ({ open: open ? c.open.filter((n) => n !== name) : [...c.open, name] }));
  };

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

  const busy = [model.types, model.tags, model.teams].some((s) => s.state === "loading");
  const body = (id: SectionId): ReactNode => {
    const section = model[id];
    if (section.state === "loading") return <p className="gl-note">Loading…</p>;
    if (section.state === "error") return <p className="gl-note gl-error">Could not be read.</p>;
    if (id === "types") {
      const types = (section as { items: GlossaryType[] }).items;
      const loaded: Record<string, GlossaryField[]> = {};
      for (const [n, f] of Object.entries(model.fields))
        if (f.state === "ready") loaded[n] = f.items;
      const blocks = new Map(filterTypeBlocks(query, types, loaded).map((b) => [b.type.name, b]));
      if (blocks.size === 0)
        return searching ? NO_MATCH : <p className="gl-note">No work item types.</p>;
      const groups = model.groups ?? [{ types: types.map((t) => t.name), bugs: [] }];
      return groups.flatMap((g) => {
        const shown = g.types.flatMap((n) => {
          const rows = blocks.get(n);
          return rows ? [rows] : [];
        });
        if (shown.length === 0) return [];
        return [
          <div key={g.name ?? "all"} className="gl-group">
            {g.name ? <h3 className="gl-level">{g.name}</h3> : null}
            {shown.map((rows) => (
              <TypeBlock
                key={rows.type.name}
                t={rows.type}
                open={searching || state.open.includes(rows.type.name)}
                toggle={() => toggleBlock(rows.type.name)}
                rows={rows}
                section={model.fields[rows.type.name]}
                searching={searching}
                bug={g.bugs.includes(rows.type.name)}
              />
            ))}
          </div>,
        ];
      });
    }
    const all = (section as { items: string[] }).items;
    const items = filterTags(query, all);
    return id === "teams"
      ? teamsBody(all, items, searching)
      : listBody(items, searching, "No tags in this project", "Tags");
  };
  return (
    <main className="gl-screen">
      <header className="gl-head">
        <div className="gl-titles">
          <h1 className="gl-title">{model.project}</h1>
          {model.process ? <p className="gl-process">{processLine(model.process)}</p> : null}
        </div>
        <div className="gl-search">
          <SearchField
            compact
            label="Search the glossary"
            value={query}
            onValueChange={setQuery}
            placeholder={searchHints(model)}
          />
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
              <Button
                variant="raw"
                inline
                folds={open ? "open" : "closed"}
                onClick={() =>
                  update((c) => ({
                    folded: open ? [...c.folded, id] : c.folded.filter((f) => f !== id),
                  }))
                }
              >
                <span className="gl-toggle">
                  {open ? "▾" : "▸"} {title}
                </span>
              </Button>
            </h2>
            <Fold open={open}>{body(id)}</Fold>
          </section>
        );
      })}
    </main>
  );
}
