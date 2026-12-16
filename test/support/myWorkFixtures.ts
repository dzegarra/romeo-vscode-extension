import type { ConnectionData } from "../../src/azdo/endpoints/core";
import { buildList } from "../../src/core/myWork/buildList";
import { myWorkQuery, scopesOf } from "../../src/core/myWork/query";
import type { MyWorkList, WorkItem } from "../../src/core/myWork/model";
import { groupCurrentSprints } from "../../src/core/sprints/group";
import { loadFixture, projectAnswer, projectFixture, type ProjectSlug } from "../fixtures";
import { processModelOf, teamBacklogOf } from "./processFixtures";
import { inScopes, scopesIn } from "./myWorkWiql";
import { teamOf } from "./teamFixtures";

// The sprint list built from the recorded fixtures, as the store will build it from live answers:
// the query result is simulated (my items in the current sprints), every item of the project is "read".

export const ME = loadFixture<ConnectionData>("_org/connectionData.json").authenticatedUser.id;

export function listOf(
  slug: ProjectSlug,
  teamNames?: string[],
  opts: {
    resolvedCountsAsDone?: boolean;
    oneCardPerItem?: boolean;
    edit?: (items: Map<number, WorkItem>) => void;
  } = {},
): MyWorkList {
  const p = projectFixture(slug);
  const names = teamNames ?? [p.teams.find((t) => t.isDefault)!.name];
  const teams = names.map((n) => teamOf(slug, n));
  const groups = groupCurrentSprints(teams);
  const all = projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value;
  const items = new Map(all.map((w) => [w.id, structuredClone(w)]));
  opts.edit?.(items);
  const scopes = scopesIn(myWorkQuery(scopesOf(groups)) ?? "");
  const mine = [...items.values()]
    .filter(
      (w) =>
        (w.fields["System.AssignedTo"] as { id?: string } | undefined)?.id === ME &&
        inScopes(scopes, w),
    )
    .map((w) => w.id);
  const backlogs = new Map(teams.map((t) => [t.id, safe(() => teamBacklogOf(slug, t.name))]));
  return buildList({
    meId: ME,
    mine,
    items,
    groups,
    backlogs,
    ...(opts.resolvedCountsAsDone ? { resolvedCountsAsDone: true } : {}),
    ...(opts.oneCardPerItem ? { oneCardPerItem: true } : {}),
    process: processModelOf(slug),
  });
}

function safe<T>(f: () => T): T | undefined {
  try {
    return f();
  } catch {
    return undefined;
  }
}

/** A compact shape of a list for assertions: `#12[13,14,15,21]`, closed after `|`. */
export function shape(list: MyWorkList): string[] {
  const card = (c: { id: number; rows: { id: number }[] }) =>
    c.rows.length ? `#${c.id}[${c.rows.map((r) => r.id).join(",")}]` : `#${c.id}`;
  return list.groups.map(
    (g) =>
      `${g.sprint.name}: ${g.cards.open.map(card).join(" ")} | closed ${g.cards.closed.map(card).join(" ")}` +
      (g.other.open.length + g.other.closed.length
        ? ` | other ${[...g.other.open, ...g.other.closed].map(card).join(" ")}`
        : ""),
  );
}
