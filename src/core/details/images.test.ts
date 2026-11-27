import { describe, expect, it } from "vitest";
import { embedImages, imageLabel, imageSources, isOrganizationImage } from "./images";

const A = "https://dev.azure.com/contoso/proj/_apis/wit/attachments/1?fileName=a.png";
const B = "https://contoso.visualstudio.com/proj/_apis/wit/attachments/2?fileName=b.png";
const OTHER = "https://example.com/c.png";

describe("imageSources", () => {
  it("lists the organization's images, once, in order", () => {
    const html = `<p><img src="${A.replaceAll("&", "&amp;")}"><img src="${OTHER}"><img src="${B}"><img src="${A}"></p>`;
    expect(imageSources(html, "contoso")).toEqual([A, B]);
  });
  it("decodes entities in the source", () => {
    const url = "https://dev.azure.com/contoso/p/a?x=1&y=2";
    expect(
      imageSources(`<img src="https://dev.azure.com/contoso/p/a?x=1&amp;y=2">`, "contoso"),
    ).toEqual([url]);
  });
  it("is empty without images", () => {
    expect(imageSources("<p>text</p>", "contoso")).toEqual([]);
  });
});

describe("isOrganizationImage", () => {
  it("matches dev.azure.com/{org}/ and {org}.visualstudio.com, case-insensitively", () => {
    expect(isOrganizationImage(A, "contoso")).toBe(true);
    expect(isOrganizationImage(B, "Contoso")).toBe(true);
    expect(isOrganizationImage("https://DEV.azure.com/CONTOSO/x", "contoso")).toBe(true);
  });
  it("rejects other organizations, hosts and look-alikes", () => {
    expect(isOrganizationImage("https://dev.azure.com/other/x", "contoso")).toBe(false);
    expect(isOrganizationImage("https://dev.azure.com/contoso-evil/x", "contoso")).toBe(false);
    expect(isOrganizationImage("https://other.visualstudio.com/x", "contoso")).toBe(false);
    expect(isOrganizationImage("https://contoso.visualstudio.com.evil.com/x", "contoso")).toBe(
      false,
    );
    expect(isOrganizationImage("https://evil.com/dev.azure.com/contoso/x", "contoso")).toBe(false);
    expect(isOrganizationImage("https://dev.azure.com@evil.com/contoso/x", "contoso")).toBe(false);
    expect(isOrganizationImage("ftp://dev.azure.com/contoso/x", "contoso")).toBe(false);
    expect(isOrganizationImage("not a url", "contoso")).toBe(false);
    expect(isOrganizationImage(A, "")).toBe(false);
  });
});

describe("embedImages", () => {
  const html = `<p>a</p><img src="${A}"><b>x</b><img src="${OTHER}"><img src="${B}">`;
  it("puts the data URI in place of each downloaded source and links the rest", () => {
    const uri = "data:image/png;base64,AAAA";
    expect(embedImages(html, new Map([[A, uri]]))).toBe(
      `<p>a</p><img src="${uri}"><b>x</b><a href="${OTHER}" data-external-image="">Image: example.com/c.png</a><a href="${B}" data-external-image="">${imageLabel(B)}</a>`,
    );
  });
  it("accepts a record", () => {
    expect(embedImages(`<img src="${A}">`, { [A]: "data:image/png;base64,AA" })).toBe(
      `<img src="data:image/png;base64,AA">`,
    );
  });
  it("escapes the url it shows and ignores a data uri that is not an image", () => {
    const u = "https://example.com/a?x=1&y=2";
    expect(
      embedImages(
        `<img src="https://example.com/a?x=1&amp;y=2">`,
        new Map([[u, "data:text/html,x"]]),
      ),
    ).toBe(
      `<a href="https://example.com/a?x=1&amp;y=2" data-external-image="">Image: example.com/a</a>`,
    );
  });
  it("labels a link with the host and path, no scheme", () => {
    expect(imageLabel("https://example.com/mockup.png?x=1")).toBe("Image: example.com/mockup.png");
    expect(imageLabel("https://example.com/")).toBe("Image: example.com");
    expect(imageLabel("not a url")).toBe("Image: not a url");
  });
  it("changes nothing without images", () => {
    expect(embedImages("<p>a</p>", new Map())).toBe("<p>a</p>");
  });
});
