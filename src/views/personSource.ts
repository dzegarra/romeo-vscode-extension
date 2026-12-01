import type { WorkItemCard } from "../core/myWork/model";
import type { PullRequestFact } from "../core/sidebar/inputs";
import { daysOffOf, type DaysOff } from "../core/team/daysOff";
import type { Person as TeamPerson, TeamChoice } from "../core/team/people";
import type { PersonSource } from "./personChannel";

// What the host holds of a person (018 FR-011), found lazily when a PersonCard opens. Everything
// comes from memory (the work items and pull requests already read, the members and days off
// already read): nothing here reads or requests. No vscode import.

export interface PersonSourceDeps {
  cards: () => readonly WorkItemCard[];
  pullRequests: () => readonly PullRequestFact[];
  /** The followed teams, and the members read so far per team id (only the ones read). */
  teams: () => readonly TeamChoice[];
  members: () => ReadonlyMap<string, readonly TeamPerson[]>;
  /** The days off held; undefined: none read. */
  daysOff: () => DaysOff | undefined;
}

interface Known {
  id?: string;
  uniqueName?: string;
}

const lower = (s: string | undefined): string => (s ?? "").trim().toLowerCase();

export function personSource(deps: PersonSourceDeps): PersonSource {
  /** Every identity the host holds, with what it knows of each, as the one who matches `key`/`name`. */
  function find(key: string, name: string): Known {
    const out: Known = {};
    const take = (
      who: { id?: string; uniqueName?: string; key?: string; name?: string } | undefined,
    ): void => {
      if (!who) return;
      const same = (who.key !== undefined && who.key === key) || lower(who.name) === lower(name);
      if (!same) return;
      if (!out.id && who.id) out.id = who.id;
      if (!out.uniqueName && who.uniqueName) out.uniqueName = who.uniqueName;
    };
    const person = (p: WorkItemCard["assignee"]) =>
      p &&
      take({
        ...(p.id ? { id: p.id } : {}),
        ...(p.uniqueName ? { uniqueName: p.uniqueName } : {}),
        ...(p.personKey ? { key: p.personKey } : {}),
        name: p.displayName,
      });
    for (const c of deps.cards()) {
      person(c.assignee);
      for (const r of c.rows) person(r.assignee);
    }
    for (const pr of deps.pullRequests()) {
      take({
        ...(pr.authorUniqueName ? { uniqueName: pr.authorUniqueName } : {}),
        ...(pr.personKey ? { key: pr.personKey } : {}),
        ...(pr.author ? { name: pr.author } : {}),
      });
      for (const r of pr.reviewers ?? [])
        take({
          id: r.id,
          ...(r.uniqueName ? { uniqueName: r.uniqueName } : {}),
          ...(r.personKey ? { key: r.personKey } : {}),
          name: r.displayName,
        });
    }
    for (const members of deps.members().values())
      for (const m of members)
        take({
          id: m.id,
          ...(m.uniqueName ? { uniqueName: m.uniqueName } : {}),
          ...(m.personKey ? { key: m.personKey } : {}),
          name: m.name,
        });
    return out;
  }

  return {
    uniqueName: (key, name) => find(key, name).uniqueName,
    teams(key, name) {
      const read = deps.members();
      if (read.size === 0) return undefined;
      const who = find(key, name);
      const out: string[] = [];
      for (const team of deps.teams()) {
        const members = read.get(team.id);
        if (
          members?.some(
            (m) =>
              (m.personKey !== undefined && m.personKey === key) ||
              (!!who.id && lower(m.id) === lower(who.id)) ||
              lower(m.name) === lower(name),
          )
        )
          out.push(team.name);
      }
      return out;
    },
    daysOff(key, name) {
      const held = deps.daysOff();
      if (!held) return undefined;
      const who = find(key, name);
      return daysOffOf(held, who);
    },
  };
}
