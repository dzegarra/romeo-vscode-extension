import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MiniTrack } from "./MiniTrack/MiniTrack.tsx";
import { TrackBars } from "./TrackBars/TrackBars.tsx";
import {
  BRANCH_PUSHED,
  CI_FAILED_MINE,
  DONE,
  IN_REVIEW,
  REMOVED,
  VOTE_NEEDED,
  track,
} from "./TrackBars/storyTracks.ts";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const caption = (out: string) =>
  (/<p [^>]*data-caption[^>]*>(.*?)<\/p>/.exec(out)?.[1] ?? "").replace(/<[^>]+>/g, "");

describe("TrackBars (018 T015)", () => {
  it("draws one bar per station, named for a screen reader, and names the station to look at", () => {
    const out = html(<TrackBars stations={CI_FAILED_MINE} label="Track of 24" />);
    expect(out).toContain('aria-label="Track of 24"');
    expect(out.match(/<li /g)).toHaveLength(6);
    expect(out).toContain('aria-label="CI: your move, failed on PR 57"');
    expect(caption(out)).toBe("CI · failed on PR 57");
    expect(out).toContain('data-look-at="ci"');
  });

  it("says what comes next when the station to look at is not reached", () => {
    const out = html(<TrackBars stations={BRANCH_PUSHED} label="t" />);
    expect(caption(out)).toBe("Next: Pull request · branch pushed");
  });

  it("says Done, with its note, when every station passed", () => {
    expect(caption(html(<TrackBars stations={DONE} label="t" />))).toBe(
      "Done · PR merged, every task done",
    );
    expect(caption(html(<TrackBars stations={track("pppppp")} label="t" />))).toBe("Done");
  });

  it("says removed, and what it does not know", () => {
    expect(caption(html(<TrackBars stations={REMOVED} label="t" removed />))).toBe(
      "Done · removed",
    );
    const unknown = html(
      <TrackBars stations={track("xxxxxx")} label="t" notKnown="links not read" />,
    );
    expect(caption(unknown)).toBe("Not known: links not read");
    expect(unknown).toContain("Branch: not known");
  });

  it("adds what the track does not show, after the line", () => {
    const out = html(<TrackBars stations={IN_REVIEW} label="t" more="+1 PR" />);
    expect(caption(out)).toBe("Review · 1 of 2 approved +1 PR");
  });

  it("names the stations under the bars in full, in short, or not at all", () => {
    const names = (n: "none" | "short" | "full") =>
      [
        ...html(<TrackBars stations={VOTE_NEEDED} label="t" names={n} />).matchAll(
          /<ol[^>]*aria-hidden[^>]*>(.*?)<\/ol>/g,
        ),
      ].flatMap((m) => [...m[1]!.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((x) => x[1]));
    expect(names("none")).toEqual([]);
    expect(names("short")).toEqual(["Branch", "PR", "CI", "Review", "Ready", "Done"]);
    expect(names("full")).toEqual([
      "Branch",
      "Pull request",
      "CI",
      "Review",
      "Ready to be merged",
      "Done",
    ]);
  });
});

describe("MiniTrack tooltip", () => {
  it("has one line per station, and takes a tooltip of its own", () => {
    const out = html(<MiniTrack stations={BRANCH_PUSHED} compact />);
    expect(out).toContain("Branch: passed");
    expect(out).toContain("Ready to be merged: not reached");
    expect(html(<MiniTrack stations={DONE} compact title="PR 57 · merged" />)).toContain(
      'aria-label="PR 57 · merged"',
    );
  });
});

describe("MiniTrack strip", () => {
  it("labels the bars with the short names, bolds the station to look at, and names it below", () => {
    const out = html(<MiniTrack stations={CI_FAILED_MINE} />);
    expect(
      [...out.matchAll(/<b [^>]*aria-hidden="true"[^>]*>(.*?)<\/b>/g)].map((m) => m[1]),
    ).toEqual(["Branch", "PR", "CI", "Review", "Ready", "Done"]);
    expect(caption(out)).toBe("CI · failed on PR 57");
    expect(out).toContain('data-look-at="ci"');
    expect(caption(html(<MiniTrack stations={BRANCH_PUSHED} />))).toBe(
      "Next: Pull request · branch pushed",
    );
    expect(caption(html(<MiniTrack stations={REMOVED} removed />))).toBe("Done · removed");
    expect(caption(html(<MiniTrack stations={track("xxxxxx")} notKnown="links not read" />))).toBe(
      "Not known: links not read",
    );
  });
});
