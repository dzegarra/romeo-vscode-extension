import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_DAY_WIDTH,
  IterationPicker,
  TimelineAxis,
  TimelineFooter,
  TimelineGrid,
  TimelineHeader,
  TimelineRow,
  TimelineSection,
  dayX,
  ViewState,
  gridVars,
} from "../components/index.ts";
import type { Density } from "../components/DensityToggle/DensityToggle.tsx";
import type {
  Section,
  SectionId,
  TimelineHostMessage,
  TimelineMessage,
  TimelineModel,
  TimelineRow as Row,
} from "../timelineProtocol.ts";
import { useHostMessages, vsCodeApi } from "../vscode.ts";
import {
  DEFAULT_LABEL_WIDTH,
  clampLabelWidth,
  sanitizeLabelWidth,
} from "../../core/timeline/labelWidth";
import { LabelResizer } from "./LabelResizer.tsx";

const send = (m: TimelineMessage): void => vsCodeApi().postMessage(m);

/** The rows of `patch` replace the rows with the same id, at any depth. */
function patchRows(rows: Row[], patch: Row[]): Row[] {
  return rows.map((r) => {
    const p = patch.find((x) => x.id === r.id);
    const next = p ?? r;
    return next.children
      ? { ...next, children: patchRows(next.children, patch) }
      : next;
  });
}

/** Ids of the rows that are open, at any depth. */
function openIds(rows: Row[]): string[] {
  return rows.flatMap((r) => [
    ...(r.expanded ? [r.id] : []),
    ...(r.children ? openIds(r.children) : []),
  ]);
}

/** Set `expanded` on the row `id` (the host sends the children with the next model). */
function setOpen(rows: Row[], id: string, open: boolean): Row[] {
  return rows.map((r) =>
    r.id === id
      ? { ...r, expanded: open, children: open ? r.children : undefined }
      : r.children
        ? { ...r, children: setOpen(r.children, id, open) }
        : r,
  );
}

// Bars in days of the axis: [from, length].
const SKELETON = [
  [62, [0.4, 2.6], [3.4, 3.6], [7.4, 2.2]],
  [48, [1, 4.8], [6.2, 3.4]],
  [70, [0, 2.2], [2.6, 1.9], [5, 3.6]],
] as const;

function Skeleton() {
  return (
    <div aria-hidden="true">
      {SKELETON.map(([w, ...bars]) => (
        <div key={w} className="sk-row">
          <div className="sk-label">
            <span className="sk-pills">
              <span className="sk-pill" />
              <span className="sk-pill short" />
            </span>
            <span className="sk-line" style={{ width: `${String(w)}%` }} />
          </div>
          <div className="sk-lane">
            {bars.map(([left, width]) => (
              <span
                key={left}
                className="sk-bar"
                style={{
                  left: dayX(left),
                  width: `calc(var(--day-width) * ${String(width)})`,
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// The Sprint timeline page (014): it draws the model the host posts and posts what the reader
// does. Density is page state for now (saved with `setOption` in US4).

export function App({
  initialLabelWidth = DEFAULT_LABEL_WIDTH,
}: {
  /** The width stored by the host, so the first render (the skeleton too) already uses it. */
  initialLabelWidth?: number;
}) {
  const [storedWidth, setStoredWidth] = useState(() =>
    sanitizeLabelWidth(initialLabelWidth),
  );
  const screenRef = useRef<HTMLDivElement>(null);
  const [panelWidth, setPanelWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const el = screenRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPanelWidth(el.clientWidth));
    ro.observe(el);
    setPanelWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  // A narrow panel clamps what is drawn; the stored width is kept.
  const labelWidth = clampLabelWidth(storedWidth, panelWidth);
  const [model, setModel] = useState<TimelineModel | undefined>();
  const [density, setDensity] = useState<Density>("normal");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [flashed, setFlashed] = useState<string | undefined>();
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useHostMessages(
    useCallback((data: unknown) => {
      const m = data as TimelineHostMessage | undefined;
      if (m?.type === "model") setModel(m.model);
      else if (m?.type === "patch")
        setModel((cur) =>
          cur
            ? {
                ...cur,
                sections: cur.sections.map((s) => ({
                  ...s,
                  rows: patchRows(s.rows, m.rows),
                })),
              }
            : cur,
        );
    }, []),
  );
  useEffect(() => {
    send({ type: "ready" });
    return () => clearTimeout(flashTimer.current);
  }, []);

  const hovered = useRef(new Set<string>());
  const hoverPr = useCallback((key: string) => {
    if (hovered.current.has(key)) return;
    hovered.current.add(key);
    send({ type: "hoverPr", key });
  }, []);

  // The host takes the FULL set of open ids on each change; the page shows it at once.
  const applyOpen = useCallback((next: Section[], ids: string[]) => {
    setModel((cur) => (cur ? { ...cur, sections: next } : cur));
    send({ type: "expand", ids });
  }, []);
  const toggle = useCallback(
    (id: string, open: boolean) => {
      if (!model) return;
      const sections = model.sections.map((s) => ({
        ...s,
        rows: setOpen(s.rows, id, open),
      }));
      applyOpen(
        sections,
        sections.flatMap((s) => openIds(s.rows)),
      );
    },
    [model, applyOpen],
  );
  const collapseAll = useCallback(() => {
    if (!model) return;
    const strip = (rows: Row[]): Row[] =>
      rows.map((r) =>
        r.expanded ? { ...r, expanded: false, children: undefined } : r,
      );
    applyOpen(
      model.sections.map((s) => ({ ...s, rows: strip(s.rows) })),
      [],
    );
  }, [model, applyOpen]);

  const jump = useCallback((id: string) => {
    setFlashed(id);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashed(undefined), 1600);
  }, []);

  const state = model?.state ?? "loading";
  const loading = state === "loading";
  const iterations = model?.iterations ?? [];
  const axis = model?.axis;
  const dayWidth = DEFAULT_DAY_WIDTH;
  const days = axis?.days.length ?? 12;

  const picker = (
    <IterationPicker
      iterations={iterations}
      open={pickerOpen}
      onOpenChange={setPickerOpen}
      onChoose={(ids) => send({ type: "chooseIterations", ids })}
      onReset={() => send({ type: "chooseIterations", ids: [] })}
    />
  );

  const drawn = state === "ready" || loading;
  return (
    <div
      ref={screenRef}
      className="tl-screen"
      style={{ ["--label-width" as string]: `${String(labelWidth)}px` }}
      role={loading ? "status" : undefined}
      aria-busy={loading || undefined}
      aria-label={loading ? "Loading the sprint timeline" : undefined}
    >
      <div className="tl-head">
        <TimelineHeader
          picker={picker}
          density={density}
          onDensity={setDensity}
          onRefresh={() => send({ type: "refresh" })}
          onCollapseAll={collapseAll}
          loading={loading}
        />
      </div>
      {state === "empty" && (
        <div className="tl-state">
          <ViewState
            kind="noSprint"
            title="Nothing in the current sprint"
            text="Items planned in your sprints show here, on the days of the sprint."
          />
        </div>
      )}
      {state === "noDates" && (
        <div className="tl-state">
          <ViewState
            kind="noSprint"
            title="This sprint has no dates"
            text="The timeline needs the start and finish dates of the sprint. Set them in the team's sprint settings in Azure DevOps."
          />
        </div>
      )}
      {drawn && (
        <div className="tl-view">
          <div className="tl-scroll">
            <div className="tl-grid" style={gridVars(dayWidth, days)}>
              {axis && (
                <div className="tl-axis-row">
                  <div className="tl-axis-label" />
                  <TimelineAxis axis={axis} dayWidth={dayWidth} />
                </div>
              )}
              <div className="tl-body">
                <div className="tl-pinned-track" aria-hidden="true">
                  <div className="tl-pinned" />
                </div>
                {axis && (
                  <div className="tl-lines">
                    <TimelineGrid axis={axis} dayWidth={dayWidth} />
                  </div>
                )}
                <div className="tl-rows">
                  {loading || !model ? (
                    <Skeleton />
                  ) : (
                    model.sections.map((s) => (
                      <TimelineSection
                        key={s.id}
                        section={s}
                        onFold={(id: SectionId) =>
                          send({ type: "fold", section: id })
                        }
                      >
                        {s.rows.map((r) => (
                          <TimelineRow
                            key={r.id}
                            row={r}
                            density={density}
                            dayCount={days}
                            flashed={flashed === r.id}
                            onHoverPr={hoverPr}
                            onToggle={toggle}
                            onAction={(a) =>
                              send(
                                a.kind === "createPr"
                                  ? { type: "createPr", taskId: Number(a.key) }
                                  : a.kind === "checkout"
                                    ? { type: "checkout", key: a.key }
                                    : { type: "openPr", key: a.key },
                              )
                            }
                            onOpenItem={(id, kind) =>
                              send(
                                kind === "pr"
                                  ? { type: "openPr", key: String(id) }
                                  : { type: "openItem", id },
                              )
                            }
                          />
                        ))}
                      </TimelineSection>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
          {/* Over the scroll area, not in it: the pinned column's edge never moves on screen. */}
          <LabelResizer
            width={labelWidth}
            panelWidth={panelWidth}
            onResize={setStoredWidth}
            onCommit={(width) => send({ type: "setLabelWidth", width })}
          />
        </div>
      )}
      {model && <TimelineFooter footer={model.footer} onJump={jump} />}
    </div>
  );
}
