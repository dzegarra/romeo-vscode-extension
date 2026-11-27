import { describe, expect, it } from "vitest";
import { buildRichText } from "./richTextParts";

const meta = [
  {
    referenceName: "Microsoft.VSTS.Common.AcceptanceCriteria",
    name: "Acceptance Criteria",
    type: "html",
  },
  { referenceName: "System.Title", name: "Title", type: "string" },
  { referenceName: "System.Description", name: "Description", type: "html" },
  {
    referenceName: "Microsoft.VSTS.TCM.ReproSteps",
    name: "Repro Steps",
    type: "html",
  },
];

describe("buildRichText", () => {
  it("lists the html fields with a value, the description first, labelled from metadata", () => {
    const parts = buildRichText(
      {
        "System.Title": "Not rich",
        "Microsoft.VSTS.Common.AcceptanceCriteria": "<p>Done when <b>green</b></p>",
        "System.Description": '<p style="color:red" onclick="x()">Hello</p><script>bad()</script>',
        "Microsoft.VSTS.TCM.ReproSteps": "  <p>&nbsp;</p> ",
      },
      meta,
    );
    expect(parts.map((p) => p.label)).toEqual(["Description", "Acceptance Criteria"]);
    expect(parts[0]!.html).toBe("<p>Hello</p>");
    expect(parts[1]!.html).toContain("<b>green</b>");
  });

  it("embeds downloaded organization images and links the others", () => {
    const org = "https://dev.azure.com/contoso/_apis/wit/attachments/1?fileName=a.png";
    const other = "https://example.com/b.png";
    const [part] = buildRichText(
      { "System.Description": `<img src="${org}"><img src="${other}">` },
      meta,
      { [org]: "data:image/png;base64,AAA=" },
    );
    expect(part!.html).toContain('src="data:image/png;base64,AAA="');
    expect(part!.html).toContain(
      `<a href="${other}" data-external-image="">Image: example.com/b.png</a>`,
    );
    expect(part!.html).not.toContain(`src="${other}"`);
  });

  it("has nothing for an item without rich text", () => {
    expect(buildRichText({}, meta)).toEqual([]);
  });
});
