import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TimelineFooter, type TimelineFooterProps } from "./TimelineFooter.tsx";

const html = (props: TimelineFooterProps) =>
  renderToStaticMarkup(<TimelineFooter line="Editing line" editing {...props} />);
const footer = (loading: string) => ({ loading, asleep: [] });
/** The line is in the layer that shows (the other one is inert). */
const shown = (out: string) => /data-shown="true">Editing line</.test(out);

describe("TimelineFooter line", () => {
  it("takes the place of a plain text", () => {
    const out = html({ footer: footer("Release 3 · 6 items"), busy: false });
    expect(shown(out)).toBe(true);
    expect(out).toMatch(/data-shown="false" inert="">.*Release 3/);
  });

  it("is hidden while locked", () => {
    const out = html({ footer: footer("Release 3"), busy: false, editing: false });
    expect(shown(out)).toBe(false);
  });

  it("gives its place to the progress of a load or a write", () => {
    const out = html({ footer: footer("Writing · 2 of 5…") });
    expect(out).toContain("Writing · 2 of 5…");
    expect(shown(out)).toBe(false);
  });

  it("gives its place to the team's load", () => {
    const team = { state: "loading" as const, loading: "Loading the team's work", nobody: false };
    expect(shown(html({ footer: { ...footer(""), team } }))).toBe(false);
  });
});

describe("TimelineFooter edit mode", () => {
  it("marks the strip only while editing", () => {
    expect(html({ footer: footer("Release 3") })).toContain('data-editing="true"');
    expect(html({ footer: footer("Release 3"), editing: false })).toContain('data-editing="false"');
  });

  it("stays marked during a load or a write", () => {
    expect(html({ footer: footer("Writing · 2 of 5…") })).toContain('data-editing="true"');
  });
});
