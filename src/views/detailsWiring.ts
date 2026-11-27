import { imageSources } from "../core/details/images";
import type { DetailsInputs } from "../core/details/inputs";
import { buildDetailsViewModel } from "../core/details/viewModel";
import type { DetailsViewModel } from "../webview/detailsProtocol";

// Small pieces of the details panel's wiring in `extension.ts` (012 T023), kept here to be tested.

/** The web page of a work item (the same URL as the sidebar's Open). */
export function workItemUrl(org: string, project: string, id: number): string {
  return `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_workitems/edit/${id}`;
}

/**
 * What the page draws for an id: `loading` until the store has answered, then the view model with
 * the header's `webUrl` (the inputs carry no organization URL, so it is set here).
 */
export function detailsModel(
  inputs: DetailsInputs | undefined,
  connection: { org: string; project: string } | undefined,
  settings: DetailsInputs["settings"],
): DetailsViewModel {
  if (!inputs)
    return {
      ...buildDetailsViewModel({
        linked: [],
        sprints: [],
        fieldMeta: [],
        settings,
        now: Date.now(),
      }),
      status: "loading",
    };
  const model = buildDetailsViewModel(inputs);
  if (model.header && connection) {
    model.header = {
      ...model.header,
      webUrl: workItemUrl(
        connection.org,
        inputs.item?.project ?? connection.project,
        model.header.id,
      ),
    };
  }
  return model;
}

/**
 * The image URLs to ask the store for: the organization images of the model's rich text that
 * still have no data URI, each URL once per id (a failed download is not asked again, so a
 * store emit never starts a loop).
 */
export class ImageRequests {
  private readonly asked = new Map<number, Set<string>>();

  next(id: number, model: DetailsViewModel, org: string): string[] {
    const asked = this.asked.get(id) ?? new Set<string>();
    const urls = model.richText
      .flatMap((r) => imageSources(r.html, org))
      .filter((u) => !u.startsWith("data:") && !asked.has(u));
    const fresh = [...new Set(urls)];
    for (const u of fresh) asked.add(u);
    if (fresh.length > 0) this.asked.set(id, asked);
    return fresh;
  }

  forget(id?: number): void {
    if (id === undefined) this.asked.clear();
    else this.asked.delete(id);
  }
}
