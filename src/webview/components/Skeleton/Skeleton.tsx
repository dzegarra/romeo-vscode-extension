import type { CSSProperties } from "react";
import { cn } from "../../lib/cn.ts";
import { Skeleton as KitSkeleton } from "../ui/skeleton/skeleton.tsx";

export interface SkeletonProps {
  /** A CSS length; full width when left out. */
  width?: string;
  /** A CSS length: a token, e.g. `var(--space-2)`. */
  height?: string;
  /** `circle` for an avatar or a dot. */
  shape?: "line" | "circle";
  className?: string;
  style?: CSSProperties;
}

/** One placeholder block: baby-ui's, on the `track` fill (the kit's own fill disappears on cards and popups). */
export function Skeleton({ className, ...rest }: SkeletonProps) {
  return <KitSkeleton {...rest} className={cn("shrink-0 bg-track", className)} />;
}
