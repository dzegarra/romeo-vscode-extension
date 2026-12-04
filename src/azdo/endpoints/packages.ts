import { isAzdoError } from "../errors";
import type { Gateway } from "../gateway";

// Package versions on the feeds host (029, API-PKG-1..3), no logic. Read once per Fill.

const enc = encodeURIComponent;

/** One version of a package, newest first as the server lists them (API-PKG-1). */
export interface PackageVersion {
  version: string;
  publishDate?: string;
  isLatest?: boolean;
  isListed?: boolean;
  /** Present (true) only on a deleted version, and only when `includeDeleted` was sent (API-PKG-2). */
  isDeleted?: boolean;
}

/** Which path of the feeds host answered for a feed: a project feed or an organization feed. */
export type FeedScope = "project" | "organization";

/** Remembers, per feed, the path that answered (API-PKG-2). */
export type FeedScopes = Map<string, FeedScope>;

const defaultScopes: FeedScopes = new Map();

export type PackageVersionsResult =
  | { ok: true; found: boolean; versions: PackageVersion[]; scope: FeedScope }
  | {
      ok: false;
      /**
       * `noAccess`: the feeds host redirects to sign-in (API-PKG-3), or 401/403. `feedNotFound`: 404
       * on both paths. `refused`: any other answer, with the server's message.
       */
      error: { kind: "noAccess" } | { kind: "feedNotFound" } | { kind: "refused"; message: string };
    };

interface PackagesAnswer {
  value?: { name?: string; versions?: PackageVersion[] }[];
}

/**
 * The versions of the package `name` (exact match, case ignored: `packageNameQuery` is a substring
 * match, API-PKG-1) in `feed`. Tries the project path first, on 404 the organization path (no
 * project, API-PKG-2); the path that answered is kept in `scopes` and tried first next time.
 * Sign-in, offline and throttling failures throw, except the sign-in redirect of the feeds host.
 */
export async function packageVersions(
  gateway: Gateway,
  org: string,
  project: string,
  feed: string,
  name: string,
  protocolType?: string,
  scopes: FeedScopes = defaultScopes,
): Promise<PackageVersionsResult> {
  const key = `${org}/${project}/${feed}`;
  const first: FeedScope = scopes.get(key) ?? "project";
  const order: FeedScope[] =
    first === "project" ? ["project", "organization"] : ["organization", "project"];
  for (const scope of order) {
    try {
      const a = await gateway.json<PackagesAnswer>({
        org,
        method: "GET",
        baseUrl: `https://feeds.dev.azure.com/${enc(org)}`,
        path: `${scope === "project" ? `/${enc(project)}` : ""}/_apis/packaging/feeds/${enc(feed)}/packages`,
        query: {
          packageNameQuery: name,
          includeAllVersions: true,
          ...(protocolType ? { protocolType } : {}),
        },
        apiVersion: "7.1",
        jsonOnly: true,
      });
      scopes.set(key, scope);
      const wanted = name.toLowerCase();
      const pkg = (a.value ?? []).find((p) => (p.name ?? "").toLowerCase() === wanted);
      return { ok: true, found: pkg !== undefined, versions: pkg?.versions ?? [], scope };
    } catch (e) {
      if (!isAzdoError(e)) throw e;
      if (e.kind === "http" && e.status === 404) continue;
      if (
        e.kind === "signInRequired" ||
        (e.kind === "http" && (e.status ?? 0) >= 300 && e.status! < 400)
      )
        return { ok: false, error: { kind: "noAccess" } };
      if (e.kind === "http" && e.status === 403) return { ok: false, error: { kind: "noAccess" } };
      if (e.kind === "http") return { ok: false, error: { kind: "refused", message: e.message } };
      throw e;
    }
  }
  return { ok: false, error: { kind: "feedNotFound" } };
}
