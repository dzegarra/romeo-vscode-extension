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

describe("CapacityFooter calendar notes", () => {
  it("counts the possible days off, and says nothing with none", () => {
    expect(html({ calendarDays: 1 })).toContain("1 possible day off in your calendar");
    expect(html({ calendarDays: 8 })).toContain("8 possible days off in your calendar");
    expect(html({ calendarDays: 0 })).not.toContain("your calendar");
  });

  it("says since when the calendar was not read, with Retry and Connect again", () => {
    const out = html({ calendarUnread: { since: "Dec 8" } });
    expect(out).toContain("Calendar not read since Dec 8");
    expect(out).toContain("Retry");
    expect(out).toContain("Connect again…");
  });
});
