import { useEffect, useId, useRef, useState } from "react";
import type { ActionsModel, DetailsActionName } from "../../detailsProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import { Spinner } from "../StateBar/StateBar.tsx";
import s from "./ActionBar.module.css";

export type ActionBarName = DetailsActionName | "reload" | "openWeb";

export interface ActionBarProps {
  actions: ActionsModel;
  /** The action in progress (007's flow): its button says what it is doing and the rest wait. */
  running?: DetailsActionName;
  /** Nothing can be done now (offline, an unknown item). */
  disabled?: boolean;
  /** The branch is checked out in this window: "Checked out" instead of the Checkout button. */
  checkedOut?: boolean;
  /** Which menu starts open (stories only). */
  defaultOpen?: "checkout" | "more";
  onAction?: (name: ActionBarName) => void;
}

const ICON: Record<DetailsActionName, GlyphName> = {
  createBranch: "git-branch",
  checkout: "git-branch",
  createPullRequest: "git-pr",
  publish: "git-pr",
  openPullRequest: "external",
  deleteBranch: "trash",
  newBranch: "git-branch",
};

function label(name: DetailsActionName, prId?: number): string {
  const pr = prId === undefined ? "" : ` !${prId}`;
  switch (name) {
    case "createBranch":
      return "Create branch";
    case "checkout":
      return "Checkout";
    case "createPullRequest":
      return "Create pull request";
    case "publish":
      return `Publish${pr}`;
    case "openPullRequest":
      return `Open PR${pr}`;
    case "deleteBranch":
      return "Delete branch…";
    case "newBranch":
      return "New branch";
  }
}

const RUNNING: Record<DetailsActionName, string> = {
  createBranch: "Creating branch…",
  checkout: "Checking out…",
  createPullRequest: "Creating pull request…",
  publish: "Publishing…",
  openPullRequest: "Opening…",
  deleteBranch: "Deleting branch…",
  newBranch: "Creating branch…",
};

interface MenuItem {
  name: ActionBarName;
  text: string;
  danger?: boolean;
}

function Menu({
  items,
  onPick,
  onClose,
}: {
  items: MenuItem[];
  onPick: (n: ActionBarName) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => {
      if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [onClose]);
  return (
    <div
      ref={ref}
      className={s.menu}
      role="menu"
      onKeyDown={(e) => {
        const nodes = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
        const at = nodes.indexOf(document.activeElement as HTMLElement);
        if (e.key === "Escape") onClose();
        else if (e.key === "ArrowDown") nodes[(at + 1) % nodes.length]?.focus();
        else if (e.key === "ArrowUp") nodes[(at - 1 + nodes.length) % nodes.length]?.focus();
        else return;
        e.preventDefault();
      }}
    >
      {items.map((it, i) => (
        <div key={it.name} role="none">
          {it.name === "reload" && i > 0 ? <div className={s.sep} role="separator" /> : null}
          <button
            type="button"
            role="menuitem"
            className={cx(s.item, it.danger && s.danger)}
            onClick={() => onPick(it.name)}
          >
            {it.danger ? <Glyph name="trash" size={14} /> : null}
            {it.text}
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * The buttons of the details panel (012 story 3): the next step highlighted, Checkout with its
 * menu (Delete branch), and ⋯ (Reload, See in Azure DevOps and what did not fit). The host
 * decides what the next step is (`actions.primary`, or `actions.checkout.primary`); the bar
 * only draws it and reports `onAction(name)`.
 */
export function ActionBar({
  actions,
  running,
  disabled,
  checkedOut,
  defaultOpen,
  onAction,
}: ActionBarProps) {
  const [open, setOpen] = useState<"checkout" | "more" | undefined>(defaultOpen);
  const id = useId();
  const idle = !disabled && !running;
  const fire = (name: ActionBarName) => {
    setOpen(undefined);
    if (idle) onAction?.(name);
  };
  const close = () => setOpen(undefined);

  const { primary, checkout } = actions;
  const checkoutIsPrimary = !primary && checkout?.primary === true;
  // A draft pull request: Publish is the next step and Open PR stays beside it.
  const secondary =
    primary?.action === "publish" && actions.more.includes("openPullRequest")
      ? { action: "openPullRequest" as const, prId: primary.prId }
      : undefined;

  const moreItems: MenuItem[] = [];
  for (const m of actions.more) {
    if (m === "reload" || m === "openWeb") continue;
    if (m === secondary?.action) continue;
    if (m === "checkout" || m === "deleteBranch") continue;
    if (m === primary?.action) continue;
    moreItems.push({ name: m, text: label(m, primary?.prId) });
  }
  if (checkout && !checkoutIsPrimary && !checkedOut)
    moreItems.push({ name: "checkout", text: label("checkout") });
  if (checkout && !checkoutIsPrimary)
    for (const m of checkout.menu) moreItems.push({ name: m, text: label(m), danger: false });
  if (actions.more.includes("reload")) moreItems.push({ name: "reload", text: "Reload" });
  if (actions.more.includes("openWeb"))
    moreItems.push({ name: "openWeb", text: "See in Azure DevOps" });

  const busy = (name: DetailsActionName) => (
    <span className={s.busy} aria-busy="true" role="status">
      <Spinner />
      {RUNNING[name]}
    </span>
  );

  const main = primary ? (
    running === primary.action ? (
      busy(running)
    ) : (
      <Button
        variant="primary"
        icon={ICON[primary.action]}
        tabIndex={idle ? undefined : -1}
        onClick={() => fire(primary.action)}
      >
        {label(primary.action, primary.prId)}
      </Button>
    )
  ) : checkoutIsPrimary && checkout ? (
    running === "checkout" ? (
      busy("checkout")
    ) : (
      <span className={s.split}>
        <button
          type="button"
          className={cx(s.splitMain, checkout.menu.length === 0 && s.splitAlone)}
          tabIndex={idle ? undefined : -1}
          onClick={() => fire("checkout")}
        >
          <Glyph name="git-branch" size={14} />
          Checkout
        </button>
        {checkout.menu.length > 0 ? (
          <span className={s.anchor}>
            <button
              type="button"
              className={s.splitMenu}
              aria-label="Branch actions"
              aria-haspopup="menu"
              aria-expanded={open === "checkout"}
              aria-controls={`${id}-co`}
              tabIndex={idle ? undefined : -1}
              onClick={() => setOpen(open === "checkout" ? undefined : "checkout")}
            >
              <Glyph name="chevron-down" size={12} />
            </button>
            {open === "checkout" && idle ? (
              <div id={`${id}-co`} className={s.pop}>
                <Menu
                  items={checkout.menu.map((m) => ({
                    name: m,
                    text: label(m),
                    danger: true,
                  }))}
                  onPick={fire}
                  onClose={close}
                />
              </div>
            ) : null}
          </span>
        ) : null}
      </span>
    )
  ) : null;

  return (
    <div
      className={cx(s.root, disabled && s.disabled)}
      role="toolbar"
      aria-label="Actions"
      aria-disabled={disabled || undefined}
    >
      {main}
      {secondary ? (
        <Button
          variant="secondary"
          icon={ICON.openPullRequest}
          tabIndex={idle ? undefined : -1}
          onClick={() => fire("openPullRequest")}
        >
          {label("openPullRequest", secondary.prId)}
        </Button>
      ) : null}
      {checkedOut && !checkoutIsPrimary ? <span className={s.state}>Checked out</span> : null}
      <span className={s.fill} />
      {moreItems.length > 0 ? (
        <span className={s.anchor}>
          <Button
            variant="icon"
            icon="more"
            label="More actions"
            tabIndex={idle ? undefined : -1}
            onClick={() => setOpen(open === "more" ? undefined : "more")}
          />
          {open === "more" && idle ? (
            <div className={cx(s.pop, s.popEnd)}>
              <Menu items={moreItems} onPick={fire} onClose={close} />
            </div>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
