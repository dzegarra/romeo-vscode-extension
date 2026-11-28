import { describe, expect, it } from "vitest";
import { DEFAULT_DETAILS_SETTINGS } from "../core/details/inputs";
import type { DetailsViewModel } from "../webview/detailsProtocol";
import { ImageRequests, detailsModel, workItemUrl } from "./detailsWiring";

const model = (...html: string[]): DetailsViewModel =>
  ({
    ...detailsModel(undefined, undefined, DEFAULT_DETAILS_SETTINGS),
    richText: html.map((h) => ({ label: "D", html: h })),
  }) as DetailsViewModel;

describe("details wiring (012 T023)", () => {
  it("builds the web url like the sidebar's Open", () => {
    expect(workItemUrl("my org", "P/1", 7)).toBe(
      "https://dev.azure.com/my%20org/P%2F1/_workitems/edit/7",
    );
  });

  it("draws loading before the store answered", () => {
    expect(
      detailsModel(undefined, undefined, DEFAULT_DETAILS_SETTINGS).status,
    ).toBe("loading");
  });

  it("draws signed out and unreadable from the inputs", () => {
    const base = {
      linked: [],
      sprints: [],
      fieldMeta: [],
      settings: DEFAULT_DETAILS_SETTINGS,
      now: 0,
    };
    expect(
      detailsModel({ ...base, signedOut: true }, undefined, base.settings)
        .status,
    ).toBe("signedOut");
    expect(
      detailsModel(base, { org: "o", project: "p" }, base.settings).status,
    ).toBe("unreadable");
  });

  it("asks for each organization image once per id", () => {
    const own =
      "https://dev.azure.com/o/p/_apis/wit/attachments/1?fileName=a.png";
    const html = `<p><img src="${own}"><img src="https://example.com/x.png"></p>`;
    const r = new ImageRequests();
    expect(r.next(1, model(html), "o")).toEqual([own]);
    expect(r.next(1, model(html), "o")).toEqual([]);
    expect(r.next(2, model(html), "o")).toEqual([own]);
    r.forget(1);
    expect(r.next(1, model(html), "o")).toEqual([own]);
  });
});
