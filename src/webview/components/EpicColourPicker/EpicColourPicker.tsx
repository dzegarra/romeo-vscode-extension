import * as RadixPopover from "@radix-ui/react-popover";
import { useState, type CSSProperties } from "react";
import { PALETTE, themedHue } from "../../../core/planner/colours.ts";
import { Button } from "../Button/Button.tsx";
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
  const [shown, setShown] = useState(false);
  return (
    <RadixPopover.Root open={open ?? shown} onOpenChange={setShown}>
      <RadixPopover.Trigger asChild>
        <Button
          variant="raw"
          ariaLabel={`Colour of ${name}`}
          title="Colour of this group: click to change it"
        >
          <span
            className={s.square}
            style={
              {
                ["--hue" as string]: themedHue(hue, light),
                width: size,
                height: size,
                display: "block",
              } as CSSProperties
            }
          />
        </Button>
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
                <Button
                  variant="raw"
                  pressed={chosen}
                  ariaLabel={colour}
                  onClick={() => onPick?.(colour)}
                >
                  <span
                    className={s.swatch}
                    style={{ ["--hue" as string]: themedHue(colour, light) } as CSSProperties}
                  />
                </Button>
              </RadixPopover.Close>
            );
          })}
        </div>
        <Button
          variant="link"
          compact
          disabled={!custom}
          onClick={() => {
            onPick?.(null);
            setShown(false);
          }}
        >
          Back to automatic
        </Button>
      </RadixPopover.Content>
    </RadixPopover.Root>
  );
}
