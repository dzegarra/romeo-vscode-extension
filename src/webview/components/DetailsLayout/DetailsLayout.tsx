import { Fragment, type ReactNode } from "react";
import type { DetailsStatus } from "../../detailsProtocol.ts";
import { cx } from "../cx.ts";
import { ViewState, type ViewStateAction } from "../ViewState/ViewState.tsx";
import s from "./DetailsLayout.module.css";

export interface DetailsLayoutProps {
  /** Everything above the columns (header, state bar, track), stacked in the page's rhythm. */
  header: ReactNode;
  /** The main column. */
  children?: ReactNode;
  /** The side column; below the main column when the page is narrow. */
  side?: ReactNode;
  pinned?: boolean;
  canGoBack?: boolean;
  /** "Back to #23". */
  backLabel?: string;
  /** "Pin: keep #24 in its own tab". */
  pinLabel?: string;
  onBack?: () => void;
  onPin?: () => void;
}

function Bar({
  pinned,
  canGoBack,
  backLabel = "Back",
  pinLabel = "Pin: keep this item in its own tab",
  onBack,
  onPin,
}: Omit<DetailsLayoutProps, "header" | "children" | "side">) {
  if (!canGoBack && !onPin) return null;
  return (
    <div className={s.bar}>
      {canGoBack ? (
        <>
          <button
            type="button"
            className={s.icon}
            aria-label={backLabel}
            title={backLabel}
            onClick={onBack}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 3.5 5.5 8l4.5 4.5" />
            </svg>
          </button>
          <span className={s.meta}>{backLabel}</span>
        </>
      ) : null}
      <span className={s.grow} />
      {onPin ? (
        <button
          type="button"
          className={cx(s.icon, pinned && s.pinned)}
          aria-label={pinLabel}
          aria-pressed={pinned === true}
          title={pinLabel}
          onClick={onPin}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill={pinned ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9.5 2.5 13.5 6.5 11 7.5 8.5 10 8 13 3 8 6 7.5 8.5 5Z" />
            <path d="M5.5 10.5 2.5 13.5" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

/** The details page: a bar (Back, pin), the header, then the main and the side column. */
export function DetailsLayout({ header, children, side, ...bar }: DetailsLayoutProps) {
  return (
    <div className={s.root}>
      <Bar {...bar} />
      <div className={s.page}>
        {header}
        <div className={s.columns}>
          <main className={s.main}>{children}</main>
          {side ? <aside className={s.side}>{side}</aside> : null}
        </div>
      </div>
    </div>
  );
}

export interface DetailsPageStateProps extends Omit<
  DetailsLayoutProps,
  "header" | "children" | "side"
> {
  status: Exclude<DetailsStatus, "ready">;
  /** The item's id, named in the unreadable text. */
  id?: number;
  onAction?: (action: ViewStateAction) => void;
}

/** A bar of the skeleton: width and height are the board's, passed as CSS variables. */
function Sk({ w, h, round }: { w?: string; h: number; round?: "xs" | "full" }) {
  return (
    <span
      className={cx(s.sk, round === "full" && s.skFull)}
      style={{
        ...(w ? { width: w } : {}),
        height: h,
        ...(round === "xs" ? { borderRadius: "var(--radius-xs)" } : {}),
      }}
    />
  );
}

/** A skeleton of the real page: same bar, padding and columns as the loaded one. */
function PageSkeleton(bar: Omit<DetailsLayoutProps, "header" | "children" | "side">) {
  return (
    <div className={s.root}>
      <Bar {...bar} />
      <div className={s.page} aria-busy="true" aria-label="Loading the work item" role="status">
        <div className={s.skHead}>
          <Sk w="220px" h={10} />
          <div className={s.skLine}>
            <Sk w="20px" h={20} />
            <Sk w="48px" h={10} />
          </div>
          <Sk w="70%" h={18} />
          <Sk w="40%" h={18} />
          <div className={s.skLine}>
            <Sk w="20px" h={20} round="full" />
            <Sk w="72px" h={10} />
            <Sk w="64px" h={18} round="full" />
            <Sk w="56px" h={18} round="full" />
          </div>
        </div>
        <div className={s.skRail}>
          <span className={s.skSeg} />
          <span className={s.skSeg} />
          <span className={s.skSeg} />
          <span className={cx(s.skSeg, s.skSegWide)} />
        </div>
        <div className={s.columns}>
          <div className={s.main}>
            <div className={s.skBlock}>
              <Sk w="88px" h={12} />
              <Sk w="100%" h={10} />
              <Sk w="96%" h={10} />
              <Sk w="90%" h={10} />
              <Sk w="60%" h={10} />
            </div>
            <div className={s.skBlock}>
              <Sk w="120px" h={12} />
              <Sk w="94%" h={10} />
              <Sk w="72%" h={10} />
            </div>
          </div>
          <div className={s.side}>
            <div className={s.skBox}>
              <Sk w="56px" h={12} />
              <div className={s.skGrid}>
                {["80%", "60%", "30%", "70%", "55%"].map((w) => (
                  <Fragment key={w}>
                    <Sk h={10} />
                    <Sk w={w} h={10} />
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The page while there is nothing to read: loading, the item can't be read, signed out. */
export function DetailsPageState({ status, id, onAction, ...bar }: DetailsPageStateProps) {
  if (status === "loading") return <PageSkeleton {...bar} />;
  return (
    <div className={s.root}>
      <Bar {...bar} />
      <div className={s.state}>
        <div className={s.stateBox}>
          {status === "unreadable" ? (
            <ViewState
              kind="error"
              title={id === undefined ? "This item can’t be read" : `#${id} can’t be read`}
              text="It may have been deleted, or it is in a project you can’t see."
              actions={[{ label: "Retry", variant: "secondary", command: "reload" }]}
              onAction={onAction}
            />
          ) : (
            <ViewState
              kind="signIn"
              actions={[{ label: "Sign in", variant: "primary", command: "signIn" }]}
              onAction={onAction}
            />
          )}
        </div>
      </div>
    </div>
  );
}
