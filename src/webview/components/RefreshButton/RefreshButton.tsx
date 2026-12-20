import { Button } from "../Button/Button.tsx";

export interface RefreshButtonProps {
  /** A load the button stands for is running. */
  busy?: boolean;
  onRefresh?: () => void;
  /** Accessible name and tooltip when idle. */
  label?: string;
  /** Accessible name and tooltip while busy. */
  busyLabel?: string;
  focused?: boolean;
  tabIndex?: number;
}

/**
 * Refresh as an icon button with a busy state. While `busy` the arrows turn, presses are ignored
 * and focus is kept. Pass `busy` for every load the button stands for (first load, a refresh, a
 * change of scope), not only the ones it started. The look lives in Button.
 */
export function RefreshButton({
  busy,
  onRefresh,
  label = "Refresh",
  busyLabel = "Refreshing…",
  focused,
  tabIndex,
}: RefreshButtonProps) {
  return (
    <Button
      variant="icon"
      compact
      icon="refresh"
      label={label}
      busy={busy}
      busyLabel={busyLabel}
      focused={focused}
      tabIndex={tabIndex}
      onClick={onRefresh}
    />
  );
}
