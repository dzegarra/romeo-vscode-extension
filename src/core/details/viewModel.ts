import type {
  ActionsModel,
  ActivityModel,
  BranchRowModel,
  DetailsViewModel,
} from "../../webview/detailsProtocol";
import type { TrackModel } from "../../webview/protocol";
import { buildChildren } from "./children";
import { buildFields } from "./fields";
import { buildHeader } from "./header";
import type { DetailsInputs } from "./inputs";
import { buildRichText } from "./richTextParts";
import { buildStateBar } from "./stateBar";

// The details panel's view model (012, data-model.md): one builder per part. Pure. The parts
// not built yet are empty until the tasks of each story fill them in.

type Item = NonNullable<DetailsInputs["item"]>;

const NAV = { canGoBack: false, pinned: false };

const buildTrack = (_item: Item, _inputs: DetailsInputs): TrackModel | undefined => undefined;
const buildActions = (_item: Item, _inputs: DetailsInputs): ActionsModel => ({ more: [] });
const buildBranches = (_item: Item, _inputs: DetailsInputs): BranchRowModel[] => [];
const buildBeforeCompletion = (_item: Item, _inputs: DetailsInputs) => ({
  items: [] as DetailsViewModel["beforeCompletion"]["items"],
});
const buildDependencies = (
  _item: Item,
  _inputs: DetailsInputs,
): DetailsViewModel["dependencies"] => ({ predecessors: [], successors: [] });
const buildActivity = (_item: Item, _inputs: DetailsInputs): ActivityModel => ({
  state: "notLoaded",
  events: [],
  kinds: [],
  showAll: false,
});

/** Everything but `status` and `nav` is empty: used when there is no item to show. */
function emptyModel(
  status: DetailsViewModel["status"],
  nav: DetailsViewModel["nav"],
): DetailsViewModel {
  return {
    status,
    richText: [],
    actions: { more: [] },
    branches: [],
    children: { mode: "children", rows: [], canAddTask: false, taskTypes: [] },
    beforeCompletion: { items: [] },
    dependencies: { predecessors: [], successors: [] },
    fields: { groups: [], more: [] },
    activity: { state: "notLoaded", events: [], kinds: [], showAll: false },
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
    actions: buildActions(item, inputs),
    branches: buildBranches(item, inputs),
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
  const track = buildTrack(item, inputs);
  if (track) model.track = track;
  if (item.rev !== undefined) model.rev = item.rev;
  return model;
}
