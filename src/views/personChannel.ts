import { personCard } from "../core/cards/person";
import {
  parseCopyEmail,
  parsePersonWanted,
  type PersonHostMessage,
} from "../webview/personMessages";

// The person messages of one page (018 FR-011), shared by the three hosts through `AvatarLinks`:
// `personWanted` is answered from what the host already holds (0 requests), `copyEmail` goes to
// the clipboard. No vscode import.

/** What the host holds of a person. Each answer is from memory: nothing here reads or requests. */
export interface PersonSource {
  /** The sign-in name from the facts already read (assignees, PR authors and reviewers, team members). */
  uniqueName(key: string, name: string): string | undefined;
  /** Names of the followed teams the person belongs to; undefined: members not read. */
  teams(key: string, name: string): readonly string[] | undefined;
  /** ISO days off in the current sprint; undefined: days off not read. */
  daysOff(key: string, name: string): readonly string[] | undefined;
}

export interface PersonChannelDeps {
  source: PersonSource;
  post: (message: PersonHostMessage) => void;
  isVisible: () => boolean;
  copyEmail: (email: string) => void;
}

export class PersonChannel {
  constructor(private readonly deps: PersonChannelDeps) {}

  /** A `personWanted` or `copyEmail` from the page; true when the message was one (handled or ignored). */
  handle(raw: Record<string, unknown>): boolean {
    if (raw["type"] === "copyEmail") {
      const m = parseCopyEmail(raw);
      if (m) this.deps.copyEmail(m.email);
      return true;
    }
    if (raw["type"] !== "personWanted") return false;
    const m = parsePersonWanted(raw);
    if (!m || !this.deps.isVisible()) return true;
    const { source } = this.deps;
    const uniqueName = source.uniqueName(m.key, m.name);
    const teams = source.teams(m.key, m.name);
    const daysOff = source.daysOff(m.key, m.name);
    this.deps.post({
      type: "person",
      key: m.key,
      card: personCard({
        key: m.key,
        name: m.name,
        ...(uniqueName ? { uniqueName } : {}),
        ...(teams ? { teams } : {}),
        ...(daysOff ? { daysOff } : {}),
      }),
    });
    return true;
  }
}
