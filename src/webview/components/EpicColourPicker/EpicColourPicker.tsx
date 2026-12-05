import * as RadixPopover from "@radix-ui/react-popover";
import type { CSSProperties } from "react";
import { PALETTE, themedHue } from "../../../core/planner/colours.ts";
import { cx } from "../cx.ts";
import s from "./EpicColourPicker.module.css";

export interface EpicColourPickerProps {
  /** The group (Epic, Initiative…), for the accessible name. */
  name: string;
  /** The colour it has now, `#rrggbb`. */
  hue: string;
  /** The user chose that colour: "Back to automatic" is offered. */
  custom: boolean;
  /** The theme is light: the palette shows its darker hues. */
  light?: boolean;
  /** The side of the square, in pixels. */
  size?: number;
  /** Draws the palette open (stories). */
  open?: boolean;
  /** A hue of the palette, or null: back to the automatic colour (`setEpicColour`). */
  onPick?: (colour: string | null) => void;
}

/** The colour square of an Epic: a click opens the palette and "Back to automatic". */
export function EpicColourPicker({
  name,
  hue,
  custom,
  light = false,
  size = 10,
  open,
  onPick,
}: EpicColourPickerProps) {
  return (
    <RadixPopover.Root {...(open === undefined ? {} : { open })}>
      <RadixPopover.Trigger asChild>
        <button
          type="button"
          className={s.square}
          style={
            {
              ["--hue" as string]: themedHue(hue, light),
              width: size,
              height: size,
            } as CSSProperties
          }
          aria-label={`Colour of ${name}`}
          title="Colour of this group: click to change it"
        />
      </RadixPopover.Trigger>
      <RadixPopover.Content
        className={s.picker}
        aria-label="Pick a colour"
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={8}
      >
        <div className={s.swatches}>
          {PALETTE.map((colour) => {
            const chosen = custom && colour.toLowerCase() === hue.toLowerCase();
            return (
              <RadixPopover.Close asChild key={colour}>
                <button
                  type="button"
                  className={cx(s.swatch, chosen && s.on)}
                  style={{ ["--hue" as string]: themedHue(colour, light) } as CSSProperties}
                  aria-label={colour}
                  aria-pressed={chosen}
                  onClick={() => onPick?.(colour)}
                />
              </RadixPopover.Close>
            );
          })}
        </div>
        <RadixPopover.Close asChild>
          <button
            type="button"
            className={s.auto}
            disabled={!custom}
            onClick={() => onPick?.(null)}
          >
            Back to automatic
          </button>
        </RadixPopover.Close>
      </RadixPopover.Content>
    </RadixPopover.Root>
  );
}
