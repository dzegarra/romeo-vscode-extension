import type { EventNote } from "../../protocol.ts";
import type { GlyphName } from "../icons.tsx";

/** How a note's glyph is coloured: the default link blue, or the colour of what it says (052 board). */
export type NoteTone = "approved" | "suggestions" | "waiting" | "rejected" | "resolved" | "yours";

/** One line of the notes: a note of the model can make several (a vote per reviewer, a change per reviewer). */
export interface NoteLine {
  text: string;
  glyph: GlyphName;
  tone?: NoteTone;
  /** The native tooltip of the line (the names of new comments' authors). */
  title?: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const VOTE_WORDS = (vote: number): { text: string; glyph: GlyphName; tone?: NoteTone } => {
  if (vote >= 10) return { text: "approved", glyph: "circle-check", tone: "approved" };
  if (vote > 0)
    return { text: "approved with suggestions", glyph: "circle-check", tone: "suggestions" };
  if (vote <= -10) return { text: "rejected", glyph: "circle-x", tone: "rejected" };
  if (vote < 0) return { text: "is waiting for you", glyph: "clock", tone: "waiting" };
  return { text: "reset their vote", glyph: "circle" };
};

/** The lines of one note, in words (052 FR-014). Waiting states are lines too; the card draws them apart. */
export function noteLines(n: EventNote): NoteLine[] {
  switch (n.kind) {
    case "newComments": {
      const who =
        n.authors.length === 1
          ? ` from ${n.authors[0]}`
          : n.authors.length > 1
            ? ` from ${n.authors.length} people`
            : "";
      return [
        {
          text: `${plural(n.count, "new comment", "new comments")}${who}`,
          glyph: "comment-plus",
          ...(n.authors.length > 1 ? { title: n.authors.join(", ") } : {}),
        },
      ];
    }
    case "openCount":
      return [{ text: `Open comments ${n.from} → ${n.to}`, glyph: "comment" }];
    case "reopened":
      return [{ text: `${plural(n.count, "comment", "comments")} reopened`, glyph: "refresh" }];
    case "vote":
      return n.votes.map((v) => {
        const w = VOTE_WORDS(v.vote);
        return { text: `${v.name} ${w.text}`, glyph: w.glyph, ...(w.tone ? { tone: w.tone } : {}) };
      });
    case "reviewers":
      return n.changes.map((c) => ({
        glyph: "users",
        text:
          c.change === "added"
            ? `${c.name} added as a required reviewer`
            : c.change === "removed"
              ? `${c.name} removed as a reviewer`
              : c.change === "declined"
                ? `${c.name} declined to review`
                : c.change === "required"
                  ? `${c.name} is now required`
                  : `${c.name} is now optional`,
      }));
    case "replied":
      return [
        {
          text: `New replies in ${n.count} of your comments`,
          glyph: "reply",
        },
      ];
    case "resolved":
      return [{ text: `${n.count} of your comments resolved`, glyph: "check", tone: "resolved" }];
    case "newCommits":
      return [{ text: "New commits since your review", glyph: "git-commit" }];
    case "waitingForFeedback":
      return [{ text: "Waiting for your feedback", glyph: "hourglass", tone: "yours" }];
    case "waitingForReviewers":
      return [{ text: "Waiting for reviewers", glyph: "hourglass" }];
  }
}

const isWaiting = (n: EventNote) =>
  n.kind === "waitingForFeedback" || n.kind === "waitingForReviewers";

/** The notes split as the card draws them: what is new (in the box), and the waiting states (plain lines). */
export function splitNotes(notes: readonly EventNote[]): {
  fresh: EventNote[];
  waiting: EventNote[];
} {
  return { fresh: notes.filter((n) => !isWaiting(n)), waiting: notes.filter(isWaiting) };
}

/**
 * The compact dot (052 board): blue for new notes, amber for "Waiting for your feedback" alone, none for
 * "Waiting for reviewers" alone. Its native tooltip lists every note, one per line, each ending with a period.
 */
export function compactDot(
  notes: readonly EventNote[] | undefined,
): { tone: "new" | "waiting"; tip: string } | undefined {
  if (!notes?.length) return undefined;
  const { fresh, waiting } = splitNotes(notes);
  if (fresh.length === 0 && !waiting.some((w) => w.kind === "waitingForFeedback")) return undefined;
  const tip = [...waiting, ...fresh]
    .flatMap(noteLines)
    .map((l) => `${l.text}.`)
    .join("\n");
  return { tone: fresh.length ? "new" : "waiting", tip };
}
