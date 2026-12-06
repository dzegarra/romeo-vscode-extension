// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
import * as vscode from "vscode";
import {
  convertEdit,
  describeLink,
  linkChoices,
  parseLinkMenuTarget,
  removeEdit,
  type LinkEdit,
  type LinkItem,
  type LinkKind,
  type LinkMenuTarget,
} from "../core/planner/linkEdits";
import type { LinkMenuAction } from "../core/planner/linkMenu";

// The right-click commands of a link of the release planner (034): convert it into another kind (a pick list for
// the direction when it matters) or delete it. Each one makes one edit for the writer, which reads the item fresh
// and writes nothing when the link is gone. Locked plan: the menu hides the entries; a handler run anyway does nothing.

export const LINK_COMMANDS: Record<LinkMenuAction, string> = {
  dependency: "romeo-azdo.planner.linkToDependency",
  related: "romeo-azdo.planner.linkToRelated",
  duplicate: "romeo-azdo.planner.linkToDuplicate",
  delete: "romeo-azdo.planner.linkDelete",
};

export interface PlannerLinkDeps {
  items(): readonly LinkItem[];
  /** The plan is unlocked. */
  editing(): boolean;
  write(edit: LinkEdit): Promise<void>;
  pick(
    choices: readonly { label: string; detail: string }[],
    title: string,
  ): Promise<number | undefined>;
}

/** The link as drawn, before the menu changed it. */
export function drawnLink(target: LinkMenuTarget): LinkKind {
  if (target.line === "dependency")
    return { kind: "dependency", first: target.drawn[0], then: target.drawn[1] };
  return { kind: "related", a: Math.min(target.a, target.b), b: Math.max(target.a, target.b) };
}

/** The edit a menu action makes of the target; undefined when the pick list was cancelled. */
export async function linkMenuEdit(
  deps: PlannerLinkDeps,
  action: LinkMenuAction,
  target: LinkMenuTarget,
): Promise<LinkEdit | undefined> {
  const from = drawnLink(target);
  if (action === "delete") {
    return removeEdit(from, from.kind === "dependency" ? from.then : target.b);
  }
  if (action === "related") {
    return convertEdit(from, {
      kind: "related",
      a: Math.min(target.a, target.b),
      b: Math.max(target.a, target.b),
    });
  }
  const choices = linkChoices(deps.items(), target, action);
  const title =
    action === "dependency"
      ? `Make ${describeLink(from)} a dependency`
      : `Make ${describeLink(from)} a duplicate link`;
  const picked = await deps.pick(choices, title);
  const choice = picked === undefined ? undefined : choices[picked];
  return choice ? convertEdit(from, choice.link) : undefined;
}

/** A command of the menu: the argument is the webview context object. */
export function plannerLinkCommand(
  deps: PlannerLinkDeps,
  action: LinkMenuAction,
): (argument?: unknown) => Promise<void> {
  return async (argument) => {
    const target = parseLinkMenuTarget(argument);
    if (!target || !deps.editing()) return;
    const edit = await linkMenuEdit(deps, action, target);
    if (edit) await deps.write(edit);
  };
}

export function registerPlannerLinkCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: Omit<PlannerLinkDeps, "pick">,
): void {
  const full: PlannerLinkDeps = {
    ...deps,
    pick: async (choices, title) => {
      const picked = await vscode.window.showQuickPick(
        choices.map((c, i) => ({ ...c, index: i })),
        { title, placeHolder: "Which one comes first?", matchOnDetail: true },
      );
      return picked?.index;
    },
  };
  for (const action of Object.keys(LINK_COMMANDS) as LinkMenuAction[])
    context.subscriptions.push(
      vscode.commands.registerCommand(LINK_COMMANDS[action], (arg?: unknown) =>
        plannerLinkCommand(
          full,
          action,
        )(arg).catch(
          (e: unknown) =>
            void vscode.window.showErrorMessage(e instanceof Error ? e.message : String(e)),
        ),
      ),
    );
}
