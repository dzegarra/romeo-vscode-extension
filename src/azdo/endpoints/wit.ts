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
