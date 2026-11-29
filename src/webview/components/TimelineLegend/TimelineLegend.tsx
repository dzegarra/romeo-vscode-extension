import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Glyph } from "../icons.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import type { Category, TypeInfo } from "../types.ts";
import s from "./TimelineLegend.module.css";

/** One state of the process that an item on the timeline went through. */
export interface LegendState {
  name: string;
  /** The process colour, `#rrggbb`. */
  colour: string;
  /** Proposed (pale fill, light edge), in progress (filled) or in review (dashed). */
  look: "proposed" | "progress" | "review";
  /** With `proposed`: how strong the fill is (see `Span.notStarted`); "light" when left out. */
  notStarted?: "light" | "strong" | "custom";
}

export interface TimelineLegendProps {
  /** The states of the items on the timeline, in the process's order; a sample when left out. */
  states?: LegendState[];
}

const SAMPLE_STATES: LegendState[] = [
  { name: "Proposed", colour: "#b2b2b2", look: "proposed" },
  { name: "In progress", colour: "#007acc", look: "progress" },
  {
    name: "In review: in progress after its first PR",
    colour: "#007acc",
    look: "review",
  },
];

const TYPE: TypeInfo = { name: "Item", color: "#009CCC", icon: "icon_book" };

const BADGES: { category: Category; name: string; text: string }[] = [
  { category: "Proposed", name: "Proposed", text: "badge: Proposed" },
  { category: "InProgress", name: "In progress", text: "badge: InProgress" },
  { category: "Resolved", name: "Resolved", text: "badge: Resolved" },
  { category: "Completed", name: "Completed", text: "badge: Completed" },
  { category: "Removed", name: "Removed", text: "badge: Removed" },
];

function Key({ children, mark }: { children: ReactNode; mark: ReactNode }) {
  return (
    <span className={s.key}>
      {mark}
      {children}
    </span>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.group}>
      <span className={s.title}>{title}</span>
      {children}
    </div>
  );
}

const swatch = (...c: (string | false | undefined)[]) => (
  <span className={cx(s.swatch, ...c)} aria-hidden="true" />
);
const mk = (...c: (string | false | undefined)[]) => (
  <span className={cx(s.mk, ...c)} aria-hidden="true" />
);

function Vote({ ring }: { ring: string | undefined }) {
  return (
    <span className={cx(s.mk, s.vote, ring)} aria-hidden="true">
      <Avatar name="User 2" size="sm" />
    </span>
  );
}

/**
 * What the bars and marks of the Sprint timeline mean (014): state spans, the completion badge,
 * pull request phases and marks. The parent places it (a popover under the header).
 */
export function TimelineLegend({ states = SAMPLE_STATES }: TimelineLegendProps) {
  return (
    <div className={s.root} role="dialog" aria-label="Legend">
      <Group title="Work item rows">
        <div className={s.line}>
          {states.map((st) => (
            <Key
              key={`${st.name}|${st.look}|${st.notStarted ?? ""}`}
              mark={
                <span
                  className={cx(
                    s.swatch,
                    st.look === "proposed" && s.proposed,
                    st.look === "proposed" &&
                      { light: s.nsLight, strong: s.nsStrong, custom: s.nsCustom }[
                        st.notStarted ?? "light"
                      ],
                    st.look === "progress" && s.progress,
                    st.look === "review" && s.review,
                  )}
                  style={{ ["--c" as string]: st.colour }}
                  aria-hidden="true"
                />
              }
            >
              {st.name}
            </Key>
          ))}
          <Key mark={swatch(s.progress, s.approx)}>approximate: history not read yet</Key>
          <Key
            mark={
              <span className={cx(s.fin, s.done)} aria-hidden="true">
                <Glyph name="check" size={11} />
              </span>
            }
          >
            Completed, at the moment it changed
          </Key>
          <Key
            mark={
              <span className={cx(s.fin, s.removed)} aria-hidden="true">
                <Glyph name="x" size={11} />
              </span>
            }
          >
            Removed
          </Key>
          <Key mark={<span className={s.zz}>zZ</span>}>no update for 3 working days</Key>
        </div>
        <div className={s.line}>
          {BADGES.map((b) => (
            <Key
              key={b.category}
              mark={
                <RefBadge
                  kind="item"
                  id={124}
                  size="sm"
                  type={TYPE}
                  category={b.category}
                  stateName={b.name}
                  tabIndex={-1}
                />
              }
            >
              {b.text}
            </Key>
          ))}
        </div>
        <div className={s.line}>
          <Key mark={<span className={cx(s.next, s.you)}>CI &middot; failed</span>}>your move</Key>
          <Key
            mark={<span className={cx(s.next, s.todo)}>Pull request &middot; branch pushed</span>}
          >
            not reached yet
          </Key>
          <Key
            mark={<span className={cx(s.next, s.flight)}>Review &middot; waiting for votes</span>}
          >
            someone else&rsquo;s move, or running
          </Key>
        </div>
        <span className={s.hint}>
          The states and colours are the process&rsquo;s, in its order: only the states of the items
          on the timeline are listed. The id badge takes the colour of the state category.
        </span>
      </Group>
      <Group title="Pull request rows">
        <div className={s.line}>
          <Key mark={swatch(s.taskTodo)}>Task to do</Key>
          <Key mark={swatch(s.phImpl)}>Implementation</Key>
          <Key mark={swatch(s.phDraft)}>Draft</Key>
          <Key mark={swatch(s.phReview)}>Review</Key>
          <Key mark={swatch(s.phReady)}>Ready to merge</Key>
          <Key
            mark={
              <span className={s.merged} aria-hidden="true">
                <Glyph name="git-merge" size={11} />
              </span>
            }
          >
            Merged
          </Key>
        </div>
        <div className={s.line}>
          <Key mark={mk(s.commit)}>first commit</Key>
          <Key mark={mk(s.push)}>push</Key>
          <Key mark={mk(s.comments)}>comments</Key>
          <Key mark={<Vote ring={s.vAdded} />}>added as reviewer</Key>
          <Key mark={<Vote ring={s.vApprove} />}>approved</Key>
          <Key mark={<Vote ring={s.vWait} />}>waits for the author</Key>
          <Key mark={<Vote ring={s.vReject} />}>rejected</Key>
          <Key
            mark={
              <>
                <span className={cx(s.mk, s.box, s.ciPass)} aria-hidden="true">
                  <Glyph name="check" size={11} />
                </span>
                <span className={cx(s.mk, s.box, s.ciFail)} aria-hidden="true">
                  <Glyph name="x" size={11} />
                </span>
              </>
            }
          >
            CI run
          </Key>
          <Key
            mark={
              <span className={cx(s.mk, s.box, s.auto)} aria-hidden="true">
                A
              </span>
            }
          >
            auto-complete
          </Key>
          <Key
            mark={
              <span className={cx(s.mk, s.box, s.conflicts)} aria-hidden="true">
                <Glyph name="alert" size={11} />
              </span>
            }
          >
            conflicts now
          </Key>
        </div>
        <div className={s.line}>
          {(["draft", "active", "merged"] as const).map((state) => (
            <Key
              key={state}
              mark={<RefBadge kind="pr" id={63} size="sm" state={state} tabIndex={-1} />}
            >
              {state}
            </Key>
          ))}
          <Key
            mark={
              <RefBadge
                kind="pr"
                id={65}
                size="sm"
                state="active"
                needsYou="Needs you"
                tabIndex={-1}
              />
            }
          >
            needs you
          </Key>
        </div>
        <span className={s.hint}>
          Marks sit on one line above the bar. At rest only a failed last CI run and conflicts show;
          the rest on hover or focus.
        </span>
      </Group>
      <Group title="Waiting for review">
        <div className={s.line}>
          <Key mark={swatch(s.wait)}>waiting for your vote, since its publication</Key>
        </div>
      </Group>
      <Group title="Days">
        <div className={s.line}>
          <Key mark={<span className={cx(s.day, s.dayOffKey)} aria-hidden="true" />}>
            day off of a person
          </Key>
          <Key mark={<span className={cx(s.day, s.band)} aria-hidden="true" />}>
            weekend or team day off
          </Key>
        </div>
      </Group>
    </div>
  );
}
