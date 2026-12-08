import type { DetailsViewModel } from "../../webview/detailsProtocol";
import { buildActions } from "./actions";
import { buildActivity } from "./activity";
import { buildBeforeCompletion } from "./beforeCompletion";
import { buildBranches } from "./branches";
import { buildChildren } from "./children";
import { buildDependencies } from "./dependencies";
import { buildFields } from "./fields";
import { buildHeader } from "./header";
import type { DetailsInputs } from "./inputs";
import { buildRichText } from "./richTextParts";
import { buildStateBar } from "./stateBar";

// The details panel's view model (012, data-model.md): one builder per part. Pure. The parts
// not built yet are empty until the tasks of each story fill them in.

const NAV = { canGoBack: false, pinned: false };

/** Everything but `status` and `nav` is empty: used when there is no item to show. */
function emptyModel(
  status: DetailsViewModel["status"],
  nav: DetailsViewModel["nav"],
): DetailsViewModel {
  return {
    status,
    richText: [],
    actions: { more: [] },
    branches: { rows: [], canNewBranch: false },
    children: { mode: "children", rows: [], canAddTask: false, taskTypes: [] },
    beforeCompletion: { items: [] },
    dependencies: { predecessors: [], successors: [] },
    fields: { groups: [], more: [] },
    activity: { state: "notLoaded", events: [], kinds: [], spansYears: false },
    nav,
  };
}

export function buildDetailsViewModel(inputs: DetailsInputs): DetailsViewModel {
  const nav = inputs.nav ?? NAV;
  const item = inputs.item;
  if (!item) return emptyModel(inputs.signedOut ? "signedOut" : "unreadable", nav);
  const model: DetailsViewModel = {
    ...emptyModel("ready", nav),
    richText: buildRichText(item.fields, inputs.fieldMeta, inputs.images),
    actions: buildActions(inputs),
    branches: buildBranches(inputs),
    children: buildChildren(item, inputs),
    beforeCompletion: buildBeforeCompletion(item, inputs),
    dependencies: buildDependencies(item, inputs),
    fields: buildFields(item, inputs),
    activity: buildActivity(item, inputs),
  };
  const header = buildHeader(item, inputs);
  if (header) model.header = header;
  const stateBar = buildStateBar(item, inputs);
  if (stateBar) model.stateBar = stateBar;
  if (item.rev !== undefined) model.rev = item.rev;
  return model;
}
