import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Fold, RefreshButton, SearchBox, ViewState } from "../components";
import type { GlossaryHostMessage, GlossaryMessage, GlossaryModel } from "../glossaryProtocol.ts";
import { useHostMessages, useVsCodeState, vsCodeApi } from "../vscode.ts";

// The Glossary page (030): a header (project, search, refresh, status line) over four folded
// sections. This is the shell: the sections show their loading and empty states; their content
// comes with the stories of the spec. The page keeps its fold state with `vscode.setState`.

const send = (m: GlossaryMessage): void => vsCodeApi().postMessage(m);

type SectionId = "fields" | "types" | "boards" | "tags";
const SECTIONS: { id: SectionId; title: string }[] = [
  { id: "fields", title: "Fields" },
  { id: "types", title: "Types" },
  { id: "boards", title: "Board columns" },
  { id: "tags", title: "Tags" },
];

interface Connection {
  signedIn: boolean;
  project?: string;
}

function sectionBody(id: SectionId, model: GlossaryModel): ReactNode {
  const s = id === "fields" ? undefined : model[id];
  if (!s || s.state === "loading") return <p className="gl-note">Loading…</p>;
  if (s.state === "error") return <p className="gl-note gl-error">Could not be read.</p>;
  if (s.state === "noTeams")
    return (
      <p className="gl-note">
        Choose teams to see their boards.{" "}
        <button type="button" className="gl-link" onClick={() => send({ type: "chooseTeams" })}>
          Choose teams…
        </button>
      </p>
    );
  return <p className="gl-note">Nothing to show.</p>;
}

export function App() {
  const [model, setModel] = useState<GlossaryModel | undefined>();
  const [conn, setConn] = useState<Connection | undefined>();
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [state, update] = useVsCodeState<{ folded: SectionId[] }>({ folded: [] });

  useHostMessages(
    useCallback((data: unknown) => {
      const m = data as GlossaryHostMessage | undefined;
      if (m?.type === "model") setModel(m.model);
      else if (m?.type === "connection")
        setConn({ signedIn: m.signedIn, ...(m.project ? { project: m.project } : {}) });
      else if (m?.type === "copied") setStatus(`Copied ${m.text}`);
    }, []),
  );
  useEffect(() => send({ type: "ready" }), []);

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

  const busy = [model.types, model.tags, model.boards].some((s) => s.state === "loading");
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
            <Fold open={open}>{sectionBody(id, model)}</Fold>
          </section>
        );
      })}
    </main>
  );
}
