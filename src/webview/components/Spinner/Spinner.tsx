import { cn } from "../../lib/cn.ts";
import { Spinner as KitSpinner } from "../ui/spinner/spinner.tsx";

export interface SpinnerProps {
  /** 14 px beside 13 px text (default); 12 px beside 12 px text and on cards. */
  size?: 12 | 14;
  /** What is loading, for screen readers. Without it the spinner is decoration: the text beside it says it. */
  label?: string;
  /** On a filled button: the button's text colour instead of blue. */
  onFill?: boolean;
}

/** The one loading spinner: baby-ui's, blue. */
export function Spinner({ size = 14, label, onFill = false }: SpinnerProps) {
  const spinner = (
    <KitSpinner
      size="sm"
      {...(label ? { label } : {})}
      className={cn("shrink-0", size === 12 && "[&>svg]:size-3", !onFill && "text-link")}
    />
  );
  return label ? (
    spinner
  ) : (
    <span className="inline-flex shrink-0" aria-hidden="true">
      {spinner}
    </span>
  );
}
