import type { Gateway } from "../gateway";
import type { ListAnswer, ProcessWorkItemType, TypeState } from "../../core/answers";

const enc = encodeURIComponent;

/** The process-level type list with states (API-PROCX-2): 17 KB for a whole process. */
export async function processTypes(
  gateway: Gateway,
  org: string,
  templateTypeId: string,
): Promise<ProcessWorkItemType[]> {
  const a = await gateway.json<ListAnswer<ProcessWorkItemType>>({
    org,
    method: "GET",
    path: `/_apis/work/processes/${enc(templateTypeId)}/workitemtypes`,
    query: { $expand: "states,behaviors" },
    apiVersion: "7.1",
  });
  return a.value;
}

/** States of one type from the project API (API-PROC-8): the fallback source. */
export async function typeStates(
  gateway: Gateway,
  org: string,
  project: string,
  type: string,
): Promise<TypeState[]> {
  const a = await gateway.json<ListAnswer<TypeState>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/wit/workitemtypes/${enc(type)}/states`,
    apiVersion: "7.1",
  });
  return a.value;
}
