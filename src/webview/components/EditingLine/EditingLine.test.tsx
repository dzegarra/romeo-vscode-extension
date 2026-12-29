import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditingLine } from "./EditingLine.tsx";

describe("EditingLine", () => {
  it("says that changes are saved and when the plan locks", () => {
    const html = renderToStaticMarkup(<EditingLine minutes={4} />);
    expect(html.replace(/<!-- -->|<svg.*?<\/svg>|<[^>]+>/g, "")).toBe(
      "Editing: changes are saved to Azure DevOps · Locks in 4 min",
    );
    expect(html).not.toContain('role="status"');
  });
});
