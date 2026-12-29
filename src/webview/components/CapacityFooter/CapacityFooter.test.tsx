import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CapacityFooter, type CapacityFooterProps } from "./CapacityFooter.tsx";

const html = (props: CapacityFooterProps) =>
  renderToStaticMarkup(<CapacityFooter line="Editing line" editing {...props} />);
const shown = (out: string) => /data-shown="true">Editing line</.test(out);

describe("CapacityFooter line", () => {
  it("takes the place of Up to date and keeps the right side", () => {
    const out = html({ upToDate: true, warnings: [{ text: "3 outside" }], unsaved: 2 });
    expect(shown(out)).toBe(true);
    expect(out).toMatch(/data-shown="false" inert="">.*Up to date/);
    expect(out).toContain("3 outside");
    expect(out).toContain("capacity edits not saved");
  });

  it("gives its place to the progress", () => {
    const out = html({ progress: "Writing capacity…", busy: true });
    expect(out).toContain("Writing capacity…");
    expect(shown(out)).toBe(false);
  });
});

describe("CapacityFooter edit mode", () => {
  it("marks the strip only while editing", () => {
    expect(html({ upToDate: true })).toContain('data-editing="true"');
    expect(html({ upToDate: true, editing: false })).toContain('data-editing="false"');
  });

  it("stays marked during a load or a write", () => {
    const out = html({ progress: "Writing capacity…", busy: true });
    expect(out).toContain('data-editing="true"');
  });
});
