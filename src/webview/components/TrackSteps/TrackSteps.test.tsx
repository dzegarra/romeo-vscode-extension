import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { currentStation, type Station } from "../../../core/track/stations.ts";
import type { Track } from "../../../core/track/track.ts";
import {
  CI_FAILED_MINE,
  DONE,
  IN_REVIEW,
  NO_BRANCH,
  REMOVED,
  track as strip,
} from "../TrackBars/storyTracks.ts";
import { TrackSteps } from "./TrackSteps.tsx";

const of = (stations: Station[], morePrs?: number): Track => ({
  stations,
  lookAt: (currentStation(stations) ?? stations[5]!).id,
  caption: "",
  ...(morePrs ? { morePrs } : {}),
});
const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("TrackSteps (018 T024)", () => {
  it("names every station in full with its state and note, and the one to look at", () => {
    const out = html(<TrackSteps track={of(CI_FAILED_MINE)} />);
    for (const name of ["Branch", "Pull request", "CI", "Review", "Ready to be merged", "Done"])
      expect(out).toContain(`<span>${name}</span>`);
    expect(out.match(/<li /g)).toHaveLength(6);
    expect(out).toContain('aria-label="CI: your move, failed on PR 57"');
    expect(out).toContain("failed on PR 57</span>");
    expect(out).toContain('data-look-at="ci"');
    expect(out.match(/data-state="passed"/g)).toHaveLength(2);
  });

  it("draws a glyph for passed and your move, none for the others", () => {
    expect(html(<TrackSteps track={of(CI_FAILED_MINE)} />).match(/<svg /g)).toHaveLength(3);
    expect(html(<TrackSteps track={of(NO_BRANCH)} />)).not.toContain("<svg");
  });

  it("is silent about unknown inputs: not reached, no note, no line", () => {
    const out = html(<TrackSteps track={of(strip("pcxxxx"))} />);
    expect(out).not.toContain("data-caption");
    expect(out).not.toContain('class="TrackSteps_note');
    expect(out.match(/data-state="notReached"/g)).toHaveLength(4);
  });

  it("a lead and a detail are two spans; a branch name lead is mono", () => {
    const stations = strip("pxxxxx").map((st) =>
      st.id === "branch" ? { ...st, lead: "feature/x", leadIsBranch: true, detail: "pushed" } : st,
    );
    const out = html(<TrackSteps track={of(stations)} />);
    expect(out).toMatch(/class="[^"]*nt[^"]*lead[^"]*mono[^"]*">feature\/x<\/span>/);
    expect(out).toMatch(/class="[^"]*nt[^"]*">pushed<\/span>/);
  });

  it("says +N PRs", () => {
    const out = html(<TrackSteps track={of(IN_REVIEW, 2)} />);
    expect(out).toMatch(/data-caption[^>]*>\+2 more PRs</);
    expect(html(<TrackSteps track={of(IN_REVIEW, 1)} />)).toContain("+1 more PR<");
  });

  it("Completed: every station passed; Removed: grey, the Done station says removed", () => {
    expect(html(<TrackSteps track={of(DONE)} />).match(/data-state="passed"/g)).toHaveLength(6);
    const out = html(
      <TrackSteps
        track={of(REMOVED.map((s) => (s.id === "done" ? { ...s, lead: "removed" } : s)))}
      />,
    );
    expect(out.match(/data-state="notReached"/g)).toHaveLength(6);
    expect(out).toContain("removed</span>");
    expect(out).not.toContain("data-caption");
    expect(out).not.toContain("data-look-at");
  });
});
