import * as vscode from "vscode";
import { namingUi } from "./namingUi";
import type { CiLogProvider } from "./ciLogProvider";
import type {
  PickItem,
  PullRequestUi,
  StepResult,
  StepSession,
  StepSpec,
} from "./pullRequestActions";

// The VS Code side of 008's write slice: input box, quick picks, the one quick pick of the
// completion steps, modals, and the read-only CI document. Thin by design; the flows are in
// pullRequestActions.ts and are tested there with fakes.

type Item = vscode.QuickPickItem & { key: string; pickable: boolean };

const toItem = (i: PickItem<string> & { pickable?: boolean }): Item => ({
  key: i.key,
  label: i.label,
  pickable: i.pickable !== false,
  ...(i.description ? { description: i.description } : {}),
  ...(i.detail ? { detail: i.detail } : {}),
  ...(i.pickable === false ? { alwaysShow: true } : {}),
});

/** One `QuickPick` for all the steps: each `show` reuses it, with a back button when asked. */
function stepSession(): StepSession {
  let qp: vscode.QuickPick<Item> | undefined;
  let listeners: vscode.Disposable[] = [];
  const release = () => {
    for (const d of listeners) d.dispose();
    listeners = [];
  };
  return {
    show(spec: StepSpec): Promise<StepResult> {
      release();
      const q = (qp ??= vscode.window.createQuickPick<Item>());
      return new Promise<StepResult>((resolve) => {
        let settled = false;
        const settle = (r: StepResult) => {
          if (settled) return;
          settled = true;
          release();
          resolve(r);
        };
        let busy = false;
        let keys = [...spec.picked];
        const draw = () => {
          busy = true;
          const items = spec.items(keys).map(toItem);
          q.items = items;
          const on = new Set(keys);
          q.selectedItems = spec.canPickMany ? items.filter((i) => on.has(i.key)) : [];
          if (!spec.canPickMany && items[0]) {
            const first = items.find((i) => on.has(i.key)) ?? items[0];
            q.activeItems = [first];
          }
          busy = false;
        };
        q.title = `${spec.title} (step ${spec.step} of ${spec.of})`;
        q.placeholder = spec.placeholder;
        q.canSelectMany = spec.canPickMany;
        q.ignoreFocusOut = true;
        q.matchOnDescription = false;
        q.buttons = spec.back ? [vscode.QuickInputButtons.Back] : [];
        draw();
        listeners.push(
          q.onDidChangeSelection((sel) => {
            if (busy || !spec.canPickMany) return;
            const next = sel.filter((i) => i.pickable).map((i) => i.key);
            if (next.join() === keys.join()) return;
            keys = next;
            draw();
          }),
          q.onDidAccept(() => {
            if (spec.canPickMany) return settle({ kind: "next", keys });
            const chosen = q.selectedItems[0] ?? q.activeItems[0];
            if (chosen) settle({ kind: "next", keys: [chosen.key] });
          }),
          q.onDidTriggerButton((b) => {
            if (b === vscode.QuickInputButtons.Back) settle({ kind: "back" });
          }),
          q.onDidHide(() => settle({ kind: "cancel" })),
        );
        q.show();
      });
    },
    close() {
      release();
      qp?.dispose();
      qp = undefined;
    },
  };
}

export function pullRequestUi(ci: CiLogProvider): PullRequestUi {
  return {
    ...namingUi,
    inputTitle: (o) =>
      Promise.resolve(
        vscode.window.showInputBox({
          title: o.title,
          value: o.value,
          prompt: o.prompt,
          ignoreFocusOut: true,
          validateInput: (v) => {
            if (v.trim() === "") return "A title is required.";
            const warning = o.warn?.(v);
            return warning === undefined
              ? undefined
              : { message: warning, severity: vscode.InputBoxValidationSeverity.Warning };
          },
        }),
      ),
    async pick<K extends string>(o: {
      title: string;
      placeholder: string;
      items: readonly PickItem<K>[];
    }): Promise<K | undefined> {
      const picked = await vscode.window.showQuickPick(
        o.items.map((i) => ({
          label: i.label,
          key: i.key,
          ...(i.description ? { description: i.description } : {}),
          ...(i.detail ? { detail: i.detail } : {}),
        })),
        { title: o.title, placeHolder: o.placeholder, matchOnDescription: true },
      );
      return picked?.key;
    },
    steps: stepSession,
    modal: ({ message, detail, buttons }) =>
      Promise.resolve(
        vscode.window.showWarningMessage(
          message,
          { modal: true, ...(detail ? { detail } : {}) },
          ...buttons,
        ),
      ),
    info: (message, ...buttons) =>
      Promise.resolve(vscode.window.showInformationMessage(message, ...buttons)),
    warn: async (message) => {
      await vscode.window.showWarningMessage(message);
    },
    error: async (message) => {
      await vscode.window.showErrorMessage(message);
    },
    async showLog(name, content) {
      const doc = await vscode.workspace.openTextDocument(ci.set(name, content));
      await vscode.window.showTextDocument(doc, { preview: true });
    },
    async openExternal(url) {
      await vscode.env.openExternal(vscode.Uri.parse(url));
    },
  };
}
