import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { packageVersions, type FeedScopes } from "./packages";

const fx = (name: string) =>
  JSON.parse(readFileSync(`test/fixtures/agile/packages/${name}`, "utf8")) as unknown;

describe("packageVersions (API-PKG-1..3)", () => {
  it("reads a project feed on the feeds host and matches the name exactly, case ignored", async () => {
    const { gateway, calls } = makeGateway([{ body: fx("project-feed-packages.json") }]);
    const r = await packageVersions(
      gateway,
      "o",
      "My Project",
      "romeo-test-feed",
      "ROMEO-test-pkg",
      "UPack",
      new Map(),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.origin).toBe("https://feeds.dev.azure.com");
    expect(calls[0]!.url.pathname).toBe(
      "/o/My%20Project/_apis/packaging/feeds/romeo-test-feed/packages",
    );
    const q = calls[0]!.url.searchParams;
    expect(q.get("packageNameQuery")).toBe("ROMEO-test-pkg");
    expect(q.get("includeAllVersions")).toBe("true");
    expect(q.get("protocolType")).toBe("UPack");
    expect(r.ok && r.found).toBe(true);
    if (r.ok) {
      expect(r.versions.map((v) => v.version)).toEqual(["1.2.0", "1.1.0", "1.0.0"]);
      expect(r.versions[0]!.isLatest).toBe(true);
    }
  });

  it("a substring match only is not found", async () => {
    const { gateway } = makeGateway([{ body: fx("project-feed-packages.json") }]);
    const r = await packageVersions(gateway, "o", "p", "f", "romeo-test", undefined, new Map());
    expect(r).toMatchObject({ ok: true, found: false, versions: [] });
  });

  it("404 on the project path tries the organization path and remembers it", async () => {
    const scopes: FeedScopes = new Map();
    const { gateway, calls } = makeGateway([
      { status: 404, body: fx("feed-not-found.json") },
      { body: fx("org-feed-packages.json") },
      { body: fx("org-feed-packages.json") },
    ]);
    const r = await packageVersions(
      gateway,
      "o",
      "p",
      "org-feed",
      "romeo-test-org-pkg",
      undefined,
      scopes,
    );
    expect(r).toMatchObject({ ok: true, found: true, scope: "organization" });
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/packaging/feeds/org-feed/packages");
    expect(calls[1]!.url.pathname).toBe("/o/_apis/packaging/feeds/org-feed/packages");
    expect(calls[0]!.url.searchParams.has("protocolType")).toBe(false);
    await packageVersions(gateway, "o", "p", "org-feed", "romeo-test-org-pkg", undefined, scopes);
    expect(calls).toHaveLength(3);
    expect(calls[2]!.url.pathname).toBe("/o/_apis/packaging/feeds/org-feed/packages");
  });

  it("404 on both paths is feedNotFound", async () => {
    const f = { status: 404, body: fx("feed-not-found.json") };
    const { gateway } = makeGateway([f, f]);
    expect(await packageVersions(gateway, "o", "p", "x", "n", undefined, new Map())).toEqual({
      ok: false,
      error: { kind: "feedNotFound" },
    });
  });

  it("the 302 to sign-in is noAccess, not followed", async () => {
    const { gateway, calls } = makeGateway([
      { status: 302, headers: { Location: "https://spsprodweu.vssps.visualstudio.com/_signin" } },
    ]);
    expect(await packageVersions(gateway, "o", "p", "f", "n", undefined, new Map())).toEqual({
      ok: false,
      error: { kind: "noAccess" },
    });
    expect(calls[0]!.init.redirect).toBe("manual");
  });

  it("a 200 that is HTML is not an answer", async () => {
    const { gateway } = makeGateway([
      { body: "<html></html>", headers: { "Content-Type": "text/html" } },
    ]);
    const r = await packageVersions(gateway, "o", "p", "f", "n", undefined, new Map());
    expect(r.ok).toBe(false);
  });
});
