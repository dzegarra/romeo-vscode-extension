import type { CSSProperties, ReactNode } from "react";
import type { PlanTone } from "../../plannerProtocol.ts";
import { themedHue } from "../../../core/planner/colours.ts";
import { cx } from "../cx.ts";
import s from "./PlannerLegend.module.css";

export interface LegendHue {
  /** `#rrggbb`, a hue of the palette or the one the user chose. */
  hue: string;
  /** The Epic (or group) the hue stands for. */
  name: string;
}

export interface PlannerLegendProps {
  /** Colours by group are on (Options): off, every card is one neutral hue. */
  colourByEpic?: boolean;
  /** The process's singular name of the group level, "group" when left out. */
  groupName?: string;
  /** The hues of the Epics drawn and what they stand for. */
  hues: readonly LegendHue[];
  /** The theme is light: the palette shows its darker hues. */
  light?: boolean;
}

const MAX_LISTED = 8;

const TONES: readonly { tone: PlanTone; text: string }[] = [
  { tone: "new", text: "Not started" },
  { tone: "committed", text: "In progress" },
  { tone: "done", text: "Finished: resolved or completed" },
];

const ARROWS = [
  { cls: s.earlier, text: "predecessor ends before the successor starts" },
  { cls: s.same, text: "same sprint, or the sprints overlap (allowed when both fit)" },
  { cls: s.late, text: "predecessor ends after the successor starts" },
] as const;

const BADGES = [
  { label: "late", cls: s.bError, text: "A predecessor is planned in a later sprint" },
  {
    label: "sprint",
    cls: s.bWarn,
    text: "Its sprint is not a sprint of its team: Azure DevOps shows it in no sprint plan",
  },
  { label: "=", cls: s.bSoft, text: "A predecessor is in the same sprint" },
] as const;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.group}>
      <span className={s.title}>{title}</span>
      {children}
    </div>
  );
}

/**
 * What the colours, shades, arrows and badges of the Release planner mean now (032 FR-017). A panel
 * the page opens from the info button of the header; the parent places it.
 */
export function PlannerLegend({
  colourByEpic = true,
  groupName = "group",
  hues,
  light = false,
}: PlannerLegendProps) {
  const sample = themedHue(hues.at(0)?.hue ?? "#5AA2FF", light);
  return (
    <div className={s.root} role="dialog" aria-label="Legend">
      <Group title={colourByEpic ? `Colour: by ${groupName}` : "Colour"}>
        {colourByEpic ? (
          hues.slice(0, MAX_LISTED).map((e) => (
            <span key={e.name} className={s.line}>
              <span
                className={cx(s.swatch, s.committed)}
                style={{ ["--hue" as string]: themedHue(e.hue, light) } as CSSProperties}
                aria-hidden="true"
              />
              <span className={s.text}>{e.name}</span>
            </span>
          ))
        ) : (
          <span className={s.note}>
            Colours by {groupName} are off: every card has the same hue.
          </span>
        )}
        {colourByEpic && hues.length > MAX_LISTED && (
          <span className={s.note}>+ {hues.length - MAX_LISTED} more in the lanes</span>
        )}
      </Group>
      <Group title="Shade: by state">
        {TONES.map((t) => (
          <span key={t.tone} className={s.line}>
            <span
              className={cx(s.swatch, s[t.tone])}
              style={{ ["--hue" as string]: sample } as CSSProperties}
              aria-hidden="true"
            />
            <span className={s.text}>{t.text}</span>
          </span>
        ))}
      </Group>
      <Group title="Arrows: predecessor to successor">
        {ARROWS.map((a) => (
          <span key={a.cls} className={s.line}>
            <span className={cx(s.arrow, a.cls)} aria-hidden="true" />
            <span className={s.text}>{a.text}</span>
          </span>
        ))}
        <span className={s.note}>Faint until you hover a card.</span>
      </Group>
      <Group title="Badges">
        {BADGES.map((b) => (
          <span key={b.label} className={s.line}>
            <span className={cx(s.badge, b.cls)} aria-hidden="true">
              {b.label}
            </span>
            <span className={s.text}>{b.text}</span>
          </span>
        ))}
        <span className={s.note}>A card shows the worst of the items inside it.</span>
      </Group>
      <Group title="Timeline">
        <span className={s.line}>
          <span className={cx(s.cell, s.now)} aria-hidden="true" />
          <span className={s.text}>current sprint</span>
        </span>
        <span className={s.line}>
          <span className={cx(s.cell, s.projected)} aria-hidden="true" />
          <span className={s.text}>projected: not created yet</span>
        </span>
        <span className={s.line}>
          <span className={s.noSprint} aria-hidden="true" />
          <span className={s.text}>No sprint: not planned in a sprint yet</span>
        </span>
      </Group>
    </div>
  );
}
