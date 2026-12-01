import type { DetailsViewModel } from "../../webview/detailsProtocol";
import { NO_BRANCH_FACTS, NO_PULL_REQUEST_FACTS } from "../sidebar/inputs";
import { buildTrack as buildCardTrack, type Track } from "../track/track";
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

/** The card's track (core/track), not copied; absent when the item is not listed. */
const buildTrack = (inputs: DetailsInputs): Track | undefined =>
  inputs.card
    ? buildCardTrack({
        card: inputs.card,
        process: inputs.process ?? { types: [] },
        pullRequests: inputs.prFacts ?? NO_PULL_REQUEST_FACTS,
        branches: inputs.branchFacts ?? NO_BRANCH_FACTS,
        ...(inputs.resolvedCountsAsDone ? { resolvedCountsAsDone: true } : {}),
      })
    : undefined;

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
  const track = buildTrack(inputs);
  const model: DetailsViewModel = {
    ...emptyModel("ready", nav),
    richText: buildRichText(item.fields, inputs.fieldMeta, inputs.images),
    actions: buildActions(inputs, track),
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
  if (track) model.track = track;
  if (item.rev !== undefined) model.rev = item.rev;
  return model;
}
