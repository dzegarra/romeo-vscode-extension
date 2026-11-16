import { isAzdoError } from "../errors";
import type { Gateway } from "../gateway";
import type { ListAnswer, TypeCategory } from "../../core/answers";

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
