import type { Gateway } from "../gateway";
import type { TypeRule } from "../../core/details/inputs";
import type { ProcessEntry } from "../../core/glossary/process";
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

/** The organization's process list (API-PROCX-1), for the parent of an inherited process. */
export async function processes(gateway: Gateway, org: string): Promise<ProcessEntry[]> {
  const a = await gateway.json<
    ListAnswer<{ typeId: string; name: string; parentProcessTypeId?: string | null }>
  >({
    org,
    method: "GET",
    path: "/_apis/work/processes",
    apiVersion: "7.1",
  });
  return a.value.map((p) => ({
    typeId: p.typeId,
    name: p.name,
    ...(p.parentProcessTypeId ? { parentProcessTypeId: p.parentProcessTypeId } : {}),
  }));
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

/** The rules of one type of a process (API-PROCX-20); `witRefName` is the type's reference name. */
export async function typeRules(
  gateway: Gateway,
  org: string,
  processId: string,
  witRefName: string,
): Promise<TypeRule[]> {
  const a = await gateway.json<ListAnswer<TypeRule>>({
    org,
    method: "GET",
    path: `/_apis/work/processes/${enc(processId)}/workitemtypes/${enc(witRefName)}/rules`,
    apiVersion: "7.1",
  });
  return a.value.map((r) => ({
    conditions: r.conditions ?? [],
    actions: r.actions ?? [],
    ...(r.isDisabled !== undefined ? { isDisabled: r.isDisabled } : {}),
  }));
}
