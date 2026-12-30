import { describe, expect, it } from "vitest";
import { DEFAULT_DETAILS_SETTINGS, type DetailsInputs } from "../core/details/inputs";
import { ImageRequests, detailsModel, workItemUrl } from "./detailsWiring";

describe("details wiring (012 T023)", () => {
  it("builds the web url like the sidebar's Open", () => {
    expect(workItemUrl("my org", "P/1", 7)).toBe(
      "https://dev.azure.com/my%20org/P%2F1/_workitems/edit/7",
    );
  });

  it("draws loading before the store answered", () => {
    expect(detailsModel(undefined, undefined, DEFAULT_DETAILS_SETTINGS).status).toBe("loading");
  });

  it("draws signed out and unreadable from the inputs", () => {
    const base = {
      linked: [],
      sprints: [],
      fieldMeta: [],
      settings: DEFAULT_DETAILS_SETTINGS,
      now: 0,
    };
    expect(detailsModel({ ...base, signedOut: true }, undefined, base.settings).status).toBe(
      "signedOut",
    );
    expect(detailsModel(base, { org: "o", project: "p" }, base.settings).status).toBe("unreadable");
  });

  const own = "https://dev.azure.com/o/p/_apis/wit/attachments/1?fileName=a.png";
  const withImages = (images?: Record<string, string>): DetailsInputs => ({
    item: {
      id: 1,
      rev: 1,
      project: "p",
      type: "Story",
      state: "New",
      fields: {
        "System.Description": `<p><img src="${own}"><img src="https://example.com/x.png"></p>`,
      },
    },
    linked: [],
    sprints: [],
    fieldMeta: [{ referenceName: "System.Description", name: "Description", type: "html" }],
    settings: DEFAULT_DETAILS_SETTINGS,
    now: 0,
    ...(images ? { images } : {}),
  });

  it("asks for each organization image once per id", () => {
    const r = new ImageRequests();
    expect(r.next(1, undefined, "o")).toEqual([]);
    expect(r.next(1, withImages(), "o")).toEqual([own]);
    expect(r.next(1, withImages(), "o")).toEqual([]);
    expect(r.next(2, withImages(), "o")).toEqual([own]);
    r.forget(1);
    expect(r.next(1, withImages(), "o")).toEqual([own]);
  });

  it("the image asked for is the one the page then draws", () => {
    const data = "data:image/png;base64,AAAA";
    const [url] = new ImageRequests().next(1, withImages(), "o");
    const inputs = withImages({ [url!]: data });
    const html = detailsModel(inputs, undefined, inputs.settings).richText[0]!.html;
    expect(html).toContain(`<img src="${data}">`);
    expect(html).toContain('<a href="https://example.com/x.png"');
    expect(new ImageRequests().next(1, inputs, "o")).toEqual([]);
  });
});
