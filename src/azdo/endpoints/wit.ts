import { isAzdoError } from "../errors";
import type { Gateway } from "../gateway";
import type { IterationNode, ListAnswer, TypeCategory } from "../../core/answers";
import type { DetailsError } from "../../core/details/inputs";
import { dayStamp, type Day } from "../../core/planner/dates";
import type { BatchItem } from "../batch";

const enc = encodeURIComponent;

export async function typeCategories(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<TypeCategory[]> {
  const a = await gateway.json<ListAnswer<TypeCategory>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/workitemtypecategories`,
    apiVersion: "7.1",
  });
  return a.value;
}

/**
 * Adds an ArtifactLink to a work item (API-DEV-4): `add /relations/-`. `linked: false` when the
 * item already has the link (400, `RelationAlreadyExistsException`); any other failure throws.
 */
export async function addArtifactLink(
  gateway: Gateway,
  org: string,
  project: string,
  workItemId: number,
  url: string,
  name: string,
): Promise<{ linked: boolean }> {
  try {
    await gateway.json({
      org,
      method: "PATCH",
      path: `/${enc(project)}/_apis/wit/workitems/${workItemId}`,
      contentType: "application/json-patch+json",
      body: [
        {
          op: "add",
          path: "/relations/-",
          value: { rel: "ArtifactLink", url, attributes: { name } },
        },
      ],
      apiVersion: "7.1",
    });
    return { linked: true };
  } catch (e) {
    if (isAzdoError(e) && e.typeKey === "RelationAlreadyExistsException") return { linked: false };
    throw e;
  }
}

export type UpdateStateResult = { ok: true; item: BatchItem } | { ok: false; error: DetailsError };

/**
 * Moves a work item to `to` (API-WI-16/17): the revision the page showed is tested first, so a
 * newer one writes nothing (412 → `conflict`). A refusal of the server (rule error, no right)
 * is `refused` with Azure DevOps' own message. Nothing else is in the patch (FR-020). Sign-in,
 * offline and throttling failures throw.
 */
export async function updateState(
  gateway: Gateway,
  org: string,
  project: string,
  id: number,
  rev: number,
  to: string,
): Promise<UpdateStateResult> {
  try {
    const item = await gateway.json<BatchItem>({
      org,
      method: "PATCH",
      path: `/${enc(project)}/_apis/wit/workitems/${id}`,
      contentType: "application/json-patch+json",
      body: [
        { op: "test", path: "/rev", value: rev },
        { op: "replace", path: "/fields/System.State", value: to },
      ],
      apiVersion: "7.1",
    });
    return { ok: true, item };
  } catch (e) {
    if (isAzdoError(e, "http")) {
      if (e.status === 412) return { ok: false, error: { kind: "conflict" } };
      return { ok: false, error: { kind: "refused", message: e.message } };
    }
    throw e;
  }
}

/**
 * Assigns a work item to `to` (the person's `uniqueName` or display name, never the bare identity id:
 * API-WI-20) or, with `undefined`, empties the assignee (API-WI-21). Same behaviour as `updateState`:
 * `test /rev` first, 412 is a `conflict`, a refusal carries Azure DevOps' own message.
 */
export async function updateAssignee(
  gateway: Gateway,
  org: string,
  project: string,
  id: number,
  rev: number,
  to: string | undefined,
): Promise<UpdateStateResult> {
  try {
    const item = await gateway.json<BatchItem>({
      org,
      method: "PATCH",
      path: `/${enc(project)}/_apis/wit/workitems/${id}`,
      contentType: "application/json-patch+json",
      body: [
        { op: "test", path: "/rev", value: rev },
        to === undefined
          ? { op: "remove", path: "/fields/System.AssignedTo" }
          : { op: "add", path: "/fields/System.AssignedTo", value: to },
      ],
      apiVersion: "7.1",
    });
    return { ok: true, item };
  } catch (e) {
    if (isAzdoError(e, "http")) {
      if (e.status === 412) return { ok: false, error: { kind: "conflict" } };
      return { ok: false, error: { kind: "refused", message: e.message } };
    }
    throw e;
  }
}

/**
 * Writes one field (API-WI-24): `test /rev` + `replace`, or `remove` with `undefined` (clear). Same
 * behaviour as `updateState`: 412 is a `conflict` ("changed meanwhile"), 400 is `refused` with
 * Azure DevOps' own message (unknown field, wrong type).
 */
export async function updateField(
  gateway: Gateway,
  org: string,
  project: string,
  id: number,
  rev: number,
  refName: string,
  value: string | undefined,
): Promise<UpdateStateResult> {
  try {
    const item = await gateway.json<BatchItem>({
      org,
      method: "PATCH",
      path: `/${enc(project)}/_apis/wit/workitems/${id}`,
      contentType: "application/json-patch+json",
      body: [
        { op: "test", path: "/rev", value: rev },
        value === undefined
          ? { op: "remove", path: `/fields/${refName}` }
          : { op: "replace", path: `/fields/${refName}`, value },
      ],
      apiVersion: "7.1",
    });
    return { ok: true, item };
  } catch (e) {
    if (isAzdoError(e, "http")) {
      if (e.status === 412) return { ok: false, error: { kind: "conflict" } };
      return { ok: false, error: { kind: "refused", message: e.message } };
    }
    throw e;
  }
}

/**
 * PATCHes a work item with a ready JSON patch (API-WI-22 pattern): the planner's own `test /rev` first, so
 * 412 is a `conflict`; a 400 is `refused` with Azure DevOps' own message. Other failures throw.
 */
export async function patchWorkItem(
  gateway: Gateway,
  org: string,
  project: string,
  id: number,
  ops: readonly { op: string; path: string; value?: unknown }[],
): Promise<UpdateStateResult> {
  try {
    const item = await gateway.json<BatchItem>({
      org,
      method: "PATCH",
      path: `/${enc(project)}/_apis/wit/workitems/${id}`,
      contentType: "application/json-patch+json",
      body: ops,
      apiVersion: "7.1",
    });
    return { ok: true, item };
  } catch (e) {
    if (isAzdoError(e, "http")) {
      if (e.status === 412) return { ok: false, error: { kind: "conflict" } };
      return { ok: false, error: { kind: "refused", message: e.message } };
    }
    throw e;
  }
}

/** The fields of a new child (API-WI-18): the user's `uniqueName`, the parent's iteration and area. */
export interface ChildFields {
  title: string;
  assignedTo: string;
  iterationPath: string;
  areaPath: string;
}

export type CreateChildResult = { ok: true; item: BatchItem } | { ok: false; error: DetailsError };

/**
 * Creates a child of the item at `parentUrl` in one POST (API-WI-18): title, assignee, the
 * parent's iteration and area, and the `Hierarchy-Reverse` link; nothing else. A refusal of the
 * server (rule error, no right) is `refused` with Azure DevOps' own message; sign-in, offline
 * and throttling failures throw.
 */
export async function createChild(
  gateway: Gateway,
  org: string,
  project: string,
  type: string,
  fields: ChildFields,
  parentUrl: string,
): Promise<CreateChildResult> {
  try {
    const item = await gateway.json<BatchItem>({
      org,
      method: "POST",
      path: `/${enc(project)}/_apis/wit/workitems/$${enc(type)}`,
      contentType: "application/json-patch+json",
      body: [
        { op: "add", path: "/fields/System.Title", value: fields.title },
        { op: "add", path: "/fields/System.AssignedTo", value: fields.assignedTo },
        { op: "add", path: "/fields/System.IterationPath", value: fields.iterationPath },
        { op: "add", path: "/fields/System.AreaPath", value: fields.areaPath },
        {
          op: "add",
          path: "/relations/-",
          value: { rel: "System.LinkTypes.Hierarchy-Reverse", url: parentUrl },
        },
      ],
      apiVersion: "7.1",
    });
    return { ok: true, item };
  } catch (e) {
    if (isAzdoError(e, "http"))
      return { ok: false, error: { kind: "refused", message: e.message } };
    throw e;
  }
}

export type CreateItemResult =
  | { ok: true; id: number; rev: number }
  | { ok: false; error: DetailsError };

/**
 * Creates an item of `type` with its fields (by reference name; `undefined` ones are left out) and
 * all its links, such as parent and Related, in one POST (API-WI-28). A refusal of the server is
 * `refused` with Azure DevOps' own message; sign-in, offline and throttling failures throw.
 */
export async function createItem(
  gateway: Gateway,
  org: string,
  project: string,
  type: string,
  fields: Readonly<Record<string, unknown>>,
  links: readonly { rel: string; url: string }[],
): Promise<CreateItemResult> {
  try {
    const { id, rev } = await gateway.json<BatchItem>({
      org,
      method: "POST",
      path: `/${enc(project)}/_apis/wit/workitems/$${enc(type)}`,
      contentType: "application/json-patch+json",
      body: [
        ...Object.entries(fields)
          .filter(([, value]) => value !== undefined)
          .map(([refName, value]) => ({ op: "add", path: `/fields/${refName}`, value })),
        ...links.map(({ rel, url }) => ({ op: "add", path: "/relations/-", value: { rel, url } })),
      ],
      apiVersion: "7.1",
    });
    return { ok: true, id, rev };
  } catch (e) {
    if (isAzdoError(e, "http"))
      return { ok: false, error: { kind: "refused", message: e.message } };
    throw e;
  }
}

/**
 * Adds a dependency link on the item (API-WI-22): `test /rev` then `add /relations/-` with the
 * relation `rel` to `otherUrl`; the server adds the opposite link on the other item. 412 is a
 * `conflict`; a refusal (own id, a loop, an item that does not exist: API-WI-23) carries Azure
 * DevOps' own message. A link that already exists is not refused by the server (200, nothing
 * changes): the caller checks that first.
 */
export async function addDependency(
  gateway: Gateway,
  org: string,
  project: string,
  id: number,
  rev: number,
  rel: string,
  otherUrl: string,
): Promise<UpdateStateResult> {
  try {
    const item = await gateway.json<BatchItem>({
      org,
      method: "PATCH",
      path: `/${enc(project)}/_apis/wit/workitems/${id}`,
      contentType: "application/json-patch+json",
      body: [
        { op: "test", path: "/rev", value: rev },
        { op: "add", path: "/relations/-", value: { rel, url: otherUrl } },
      ],
      apiVersion: "7.1",
    });
    return { ok: true, item };
  } catch (e) {
    if (isAzdoError(e, "http")) {
      if (e.status === 412) return { ok: false, error: { kind: "conflict" } };
      return { ok: false, error: { kind: "refused", message: e.message } };
    }
    throw e;
  }
}

/** One update of an item (API-WI-6, API-WI-19). */
export interface WorkItemUpdate {
  id: number;
  rev: number;
  revisedBy?: { displayName?: string; uniqueName?: string };
  revisedDate?: string;
  fields?: Record<string, { oldValue?: unknown; newValue?: unknown }>;
  relations?: {
    added?: { rel: string; url: string; attributes?: Record<string, unknown> }[];
    removed?: { rel: string; url: string; attributes?: Record<string, unknown> }[];
  };
}

export const UPDATES_PAGE = 200;

/** Every update of an item (API-WI-6), paged by `$top`/`$skip` while a page is full. */
export async function workItemUpdates(
  gateway: Gateway,
  org: string,
  project: string,
  id: number,
): Promise<WorkItemUpdate[]> {
  const all: WorkItemUpdate[] = [];
  for (;;) {
    const a = await gateway.json<ListAnswer<WorkItemUpdate>>({
      org,
      method: "GET",
      path: `/${enc(project)}/_apis/wit/workItems/${id}/updates`,
      query: { $top: UPDATES_PAGE, $skip: all.length },
      apiVersion: "7.1",
    });
    all.push(...a.value);
    if (a.value.length < UPDATES_PAGE) return all;
  }
}

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * The organization's own base URL and path of `url`, or `undefined` when it is another host
 * (constitution VII: the token never goes anywhere else). Accepts `https://dev.azure.com/{org}/…`
 * and `https://{org}.visualstudio.com/…`; no port, no credentials.
 */
function ownUrl(org: string, url: string): { baseUrl: string; path: string; u: URL } | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  if (u.protocol !== "https:" || u.port !== "" || u.username !== "" || u.password !== "") {
    return undefined;
  }
  const host = u.hostname.toLowerCase();
  const o = org.toLowerCase();
  if (host === "dev.azure.com") {
    const prefix = `/${encodeURIComponent(org).toLowerCase()}/`;
    if (!u.pathname.toLowerCase().startsWith(prefix)) return undefined;
    return {
      baseUrl: `https://dev.azure.com/${encodeURIComponent(org)}`,
      path: u.pathname.slice(prefix.length - 1),
      u,
    };
  }
  if (host === `${o}.visualstudio.com`) {
    return { baseUrl: `https://${host}`, path: u.pathname, u };
  }
  return undefined;
}

/**
 * Downloads an image of the organization (an attachment of a description) through the gateway
 * and returns it as `data:<type>;base64,…` (research R6). Returns `undefined`, never throws for a
 * refusal: a URL of another host (no request is sent), a non-`image/*` answer, or one over 10 MB.
 * A failed request (offline, 404, signed out) throws `AzdoError`, like the other endpoints.
 */
export async function imageAsDataUri(
  gateway: Gateway,
  org: string,
  url: string,
): Promise<string | undefined> {
  const own = ownUrl(org, url);
  if (!own) return undefined;
  const query: Record<string, string> = {};
  own.u.searchParams.forEach((v, k) => {
    if (k !== "api-version") query[k] = v;
  });
  const answer = await gateway.binary({
    org,
    method: "GET",
    path: own.path,
    baseUrl: own.baseUrl,
    query,
    apiVersion: "7.1",
    binary: { contentTypePrefix: "image/", maxBytes: MAX_IMAGE_BYTES },
  });
  if (answer.kind !== "ok") return undefined;
  const type = answer.contentType.split(";")[0]!.trim();
  return `data:${type};base64,${Buffer.from(answer.bytes).toString("base64")}`;
}

/** A field of the project (API-WI-14): its reference name, label and kind (`html`, `history`…). */
export interface ProjectField {
  referenceName: string;
  name: string;
  type: string;
  /** `isPicklist` of API-WI-14; absent: not a picklist. */
  isPicklist?: true;
  /** `isIdentity` of API-WI-14: a person. */
  isIdentity?: true;
}

export async function projectFields(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<ProjectField[]> {
  const a = await gateway.json<{
    value?: (Partial<ProjectField> & { isPicklist?: boolean; isIdentity?: boolean })[];
  }>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/fields`,
    apiVersion: "7.1",
  });
  return (a?.value ?? []).flatMap((f) =>
    typeof f.referenceName === "string" && typeof f.name === "string"
      ? [
          {
            referenceName: f.referenceName,
            name: f.name,
            type: String(f.type ?? "string"),
            ...(f.isPicklist === true ? { isPicklist: true as const } : {}),
            ...(f.isIdentity === true ? { isIdentity: true as const } : {}),
          },
        ]
      : [],
  );
}

/**
 * The legacy form XML of one work item type of a project (API-PROCX-22): `GET
 * {project}/_apis/wit/workitemtypes/{type}`, matched by the type's name (reference names differ in
 * inherited processes). One type is 5 to 8 KB of form in a 34 to 46 KB answer, against the list's
 * 455 to 804 KB. `undefined` when the answer has no form; a failed request throws.
 */
export async function typeXmlForm(
  gateway: Gateway,
  org: string,
  project: string,
  type: string,
): Promise<string | undefined> {
  const a = await gateway.json<{ xmlForm?: unknown }>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/workitemtypes/${enc(type)}`,
    apiVersion: "7.1",
  });
  return typeof a?.xmlForm === "string" && a.xmlForm !== "" ? a.xmlForm : undefined;
}

/** One field of a type as `$expand=all` gives it (API-PROCX-20); only what the panel needs. */
export interface TypeFieldInfo {
  referenceName: string;
  /** The field's name (the Glossary's label when the form has none). Settings never match it. */
  name?: string;
  alwaysRequired: boolean;
  /** The values the field offers (`$expand=all`, API-PROCX-26); `[]` = no list. */
  allowedValues: string[];
}

/** The fields of one type of the project with `alwaysRequired` (API-PROCX-20). */
export async function typeFields(
  gateway: Gateway,
  org: string,
  project: string,
  type: string,
): Promise<TypeFieldInfo[]> {
  const a = await gateway.json<ListAnswer<TypeFieldInfo>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/workitemtypes/${enc(type)}/fields`,
    query: { $expand: "all" },
    apiVersion: "7.1",
  });
  return a.value.map((f) => ({
    referenceName: f.referenceName,
    ...(typeof f.name === "string" ? { name: f.name } : {}),
    alwaysRequired: f.alwaysRequired === true,
    allowedValues: Array.isArray(f.allowedValues)
      ? f.allowedValues.filter((v): v is string => typeof v === "string")
      : [],
  }));
}

/** The tag names of the project (API-WI-13). */
export async function projectTags(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<string[]> {
  const a = await gateway.json<ListAnswer<{ name?: unknown }>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/tags`,
    apiVersion: "7.1",
  });
  return (a?.value ?? []).flatMap((t) => (typeof t.name === "string" ? [t.name] : []));
}

export type { IterationNode };

/** The project's whole iteration tree with its dates, in one request (API-TEAM-20). */
export async function iterationTree(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<IterationNode> {
  return gateway.json<IterationNode>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/classificationnodes/iterations`,
    query: { $depth: "10" },
    apiVersion: "7.1",
  });
}

/** A link that changed since a moment (API-WI-7). */
export interface ChangedLink {
  sourceId: number;
  targetId: number;
  /** Has the direction: `System.LinkTypes.Hierarchy-Forward`. */
  linkType: string;
  /** False when the link was removed (`attributes.isActive`). */
  isActive: boolean;
  /** `attributes.changedDate`, when the answer has it. */
  changedDate?: string;
}

/** Links changed since a moment, every page (API-WI-7); the rows without ids are left out. */
export async function linksChangedSince(
  gateway: Gateway,
  org: string,
  project: string,
  since: string,
): Promise<ChangedLink[]> {
  const out: ChangedLink[] = [];
  let token: string | undefined;
  for (let page = 0; page < 20; page++) {
    const a = await gateway.json<{
      values?: { attributes?: Record<string, unknown> }[];
      isLastBatch?: boolean;
      continuationToken?: string;
    }>({
      org,
      method: "GET",
      path: `/${enc(project)}/_apis/wit/reporting/workitemlinks`,
      query: { startDateTime: since, continuationToken: token },
      apiVersion: "7.1",
    });
    for (const v of a.values ?? []) {
      const at = v.attributes ?? {};
      const { sourceId, targetId, linkType } = at;
      if (
        typeof sourceId === "number" &&
        typeof targetId === "number" &&
        typeof linkType === "string"
      )
        out.push({
          sourceId,
          targetId,
          linkType,
          isActive: at.isActive !== false,
          ...(typeof at.changedDate === "string" ? { changedDate: at.changedDate } : {}),
        });
    }
    if (a.isLastBatch !== false || !a.continuationToken) break;
    token = a.continuationToken;
  }
  return out;
}

/**
 * The URL of an iteration node (API-TEAM-24): `path` as a work item has it (`Project\\Release 1`),
 * without the project segment, which the URL already has.
 */
function iterationNodePath(project: string, path: string): string {
  const parts = path.split("\\").filter(Boolean);
  if (parts[0]?.toLowerCase() === project.toLowerCase()) parts.shift();
  return [`/${enc(project)}/_apis/wit/classificationnodes/Iterations`, ...parts.map(enc)].join("/");
}

const isMissingNode = (e: unknown): boolean =>
  isAzdoError(e, "http") && e.typeKey === "WorkItemTrackingTreeNodeNotFoundException";

/** No right to create or delete iterations: a **404** `UnauthorizedAccessException` (API-TEAM-24 f). */
export function isNoIterationPermission(e: unknown): boolean {
  return isAzdoError(e, "http") && e.typeKey === "UnauthorizedAccessException";
}

/**
 * Creates the iteration `name` under `parentPath` with its dates (API-TEAM-24); its `identifier`
 * is what a team adds. Failures throw: see `typeKey` (`ClassificationNodeDuplicateNameException`,
 * `isNoIterationPermission`…).
 */
export async function createIteration(
  gateway: Gateway,
  org: string,
  project: string,
  parentPath: string,
  node: { name: string; start: Day; end: Day },
): Promise<IterationNode> {
  const created = await gateway.json<IterationNode>({
    org,
    method: "POST",
    path: iterationNodePath(project, parentPath),
    body: {
      name: node.name,
      attributes: { startDate: dayStamp(node.start), finishDate: dayStamp(node.end) },
    },
    apiVersion: "7.1",
  });
  if (!created?.identifier) {
    throw new Error("Azure DevOps answered without the identifier of the new sprint.");
  }
  return created;
}

/** One iteration node by its path; `undefined` when it does not exist (API-TEAM-24 e). */
export async function readIteration(
  gateway: Gateway,
  org: string,
  project: string,
  path: string,
): Promise<IterationNode | undefined> {
  try {
    return await gateway.json<IterationNode>({
      org,
      method: "GET",
      path: iterationNodePath(project, path),
      apiVersion: "7.1",
    });
  } catch (e) {
    if (isMissingNode(e)) return undefined;
    throw e;
  }
}

/**
 * Deletes an iteration node (API-TEAM-24 g); `deleted: false` when it was already gone. The server
 * deletes a node in use too and moves its work items to the parent, so the caller checks first.
 * `$reclassifyId` is never sent.
 */
export async function deleteIteration(
  gateway: Gateway,
  org: string,
  project: string,
  path: string,
): Promise<{ deleted: boolean }> {
  try {
    await gateway.send({
      org,
      method: "DELETE",
      path: iterationNodePath(project, path),
      apiVersion: "7.1",
    });
    return { deleted: true };
  } catch (e) {
    if (isMissingNode(e)) return { deleted: false };
    throw e;
  }
}
