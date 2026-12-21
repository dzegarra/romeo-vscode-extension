import { Fragment } from "react";
import { headerOverflow } from "../../../core/details/actions.ts";
import type { ActionsModel, DetailsActionName } from "../../detailsProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { SplitButton } from "../Button/SplitButton.tsx";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import { Menu, MenuItem, MenuSeparator } from "../Menu/Menu.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import s from "./ActionBar.module.css";

export type ActionBarName = DetailsActionName | "reload" | "openWeb" | "allActions";

export interface ActionBarProps {
  actions: ActionsModel;
  /** The action in progress (007's flow): its button says what it is doing and the rest wait. */
  running?: DetailsActionName;
  /** Nothing can be done now (offline, an unknown item). */
  disabled?: boolean;
  /** The branch is checked out in this window: "Checked out" instead of the Checkout button. */
  checkedOut?: boolean;
  /** A narrow panel (below 560 px): only the highlighted button stays, the rest goes into ⋯ (013 FR-002). */
  narrow?: boolean;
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

interface Row {
  name: ActionBarName;
  text: string;
  danger?: boolean;
  /** The state the row reports (Checked out): marked, and it does nothing. */
  checked?: boolean;
}

/** The rows of a menu: a separator under All actions… and above Reload. */
function rows(items: Row[], onPick: (n: ActionBarName) => void) {
  return items.map((it, i) => (
    <Fragment key={it.name}>
      {it.name === "reload" && i > 0 && items[i - 1]?.name !== "allActions" ? (
        <MenuSeparator />
      ) : null}
      <MenuItem
        icon={it.danger ? "trash" : it.checked ? "check" : undefined}
        destructive={it.danger}
        state={it.checked}
        end={it.name === "openWeb" ? <Glyph name="external" size={12} /> : undefined}
        onSelect={() => (it.checked ? undefined : onPick(it.name))}
      >
        {it.text}
      </MenuItem>
      {it.name === "allActions" ? <MenuSeparator /> : null}
    </Fragment>
  ));
}

/**
 * The buttons of the details panel, drawn in the header after See in Azure DevOps (012 story 3,
 * 013 FR-001): the next step highlighted, Checkout with its menu (Delete branch), and ⋯ (Reload and
 * what did not fit: in a narrow panel only the highlighted button stays). The host
 * decides what the next step is (`actions.primary`, or `actions.checkout.primary`); the bar
 * only draws it and reports `onAction(name)`.
 */
export function ActionBar({
  actions,
  running,
  disabled,
  checkedOut,
  narrow = false,
  defaultOpen,
  onAction,
}: ActionBarProps) {
  const idle = !disabled && !running;
  const fire = (name: ActionBarName) => {
    if (idle) onAction?.(name);
  };

  const { primary, checkout } = actions;
  const checkoutIsPrimary = !primary && checkout?.primary === true;
  // A draft pull request: Publish is the next step and Open PR stays beside it.
  const secondary =
    primary?.action === "publish" && actions.more.includes("openPullRequest")
      ? { action: "openPullRequest" as const, prId: primary.prId }
      : undefined;

  // Narrow: what no longer fits beside See in Azure DevOps comes first in ⋯ (headerOverflow).
  const { overflow } = headerOverflow(actions, narrow);
  // All actions… is always first (017 FR-013): the item's whole right-click menu in a QuickPick.
  const moreItems: Row[] = [{ name: "allActions", text: "All actions…" }];
  for (const m of overflow) {
    if (m === "checkout" && checkedOut && checkout)
      moreItems.push({
        name: m,
        text: `Checked out: ${checkout.branch}`,
        checked: true,
      });
    else
      moreItems.push({
        name: m,
        text: m === "checkout" && checkout?.worktree ? "Open worktree" : label(m),
        danger: m === "deleteBranch",
      });
  }
  for (const m of actions.more) {
    if (m === "reload" || m === "openWeb") continue;
    if (m === secondary?.action) continue;
    if (m === "checkout" || m === "deleteBranch") continue;
    if (m === primary?.action) continue;
    moreItems.push({ name: m, text: label(m, primary?.prId) });
  }
  if (actions.more.includes("reload")) moreItems.push({ name: "reload", text: "Reload" });
  if (actions.more.includes("openWeb"))
    moreItems.push({ name: "openWeb", text: "See in Azure DevOps" });

  const busy = (name: DetailsActionName) => (
    <span className={s.busy} aria-busy="true" role="status">
      <Spinner onFill />
      {RUNNING[name]}
    </span>
  );

  // Checkout with its menu: the primary split when it is the next step, a secondary one beside the
  // next step otherwise ("Checked out" once the branch is here: a state, with the menu beside it).
  const split = (c: NonNullable<ActionsModel["checkout"]>, accent: boolean) => {
    const items = rows(
      c.menu.map((m) => ({ name: m, text: label(m), danger: true })),
      fire,
    );
    const text = c.worktree ? "Open worktree" : "Checkout";
    if (!accent && checkedOut)
      return (
        <span className="inline-flex items-center gap-1 text-meta text-fg-muted">
          <span className="inline-flex items-center gap-1.5 text-success">
            <Glyph name="check" size={14} />
          </span>
          Checked out
          {c.menu.length > 0 ? (
            <Menu
              compact
              defaultOpen={defaultOpen === "checkout"}
              trigger={
                <Button
                  variant="icon"
                  compact
                  icon="chevron-down"
                  label="Branch actions"
                  haspopup="menu"
                  disabled={!idle}
                />
              }
            >
              {items}
            </Menu>
          ) : null}
        </span>
      );
    if (c.menu.length === 0)
      return (
        <Button
          variant={accent ? "primary" : "secondary"}
          icon="git-branch"
          disabled={!idle}
          onClick={() => fire("checkout")}
        >
          {text}
        </Button>
      );
    return (
      <SplitButton
        variant={accent ? "primary" : "secondary"}
        icon="git-branch"
        menuLabel="Branch actions"
        disabled={!idle}
        defaultOpen={defaultOpen === "checkout"}
        onClick={() => fire("checkout")}
        menu={items}
      >
        {text}
      </SplitButton>
    );
  };

  const main = primary ? (
    running === primary.action ? (
      busy(running)
    ) : (
      <Button
        variant="primary"
        icon={ICON[primary.action]}
        disabled={!idle}
        onClick={() => fire(primary.action)}
      >
        {label(primary.action, primary.prId)}
      </Button>
    )
  ) : checkoutIsPrimary && checkout ? (
    running === "checkout" ? (
      busy("checkout")
    ) : (
      split(checkout, true)
    )
  ) : null;
  const quietCheckout = !narrow && checkout && !checkoutIsPrimary ? split(checkout, false) : null;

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
          disabled={!idle}
          onClick={() => fire("openPullRequest")}
        >
          {label("openPullRequest", secondary.prId)}
        </Button>
      ) : null}
      {quietCheckout}
      {moreItems.length > 0 ? (
        <Menu
          align="end"
          defaultOpen={defaultOpen === "more"}
          trigger={
            <Button
              variant="icon"
              icon="more"
              label="More actions"
              haspopup="menu"
              disabled={!idle}
            />
          }
        >
          {rows(moreItems, fire)}
        </Menu>
      ) : null}
    </div>
  );
}
