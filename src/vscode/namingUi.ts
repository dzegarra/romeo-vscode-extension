import * as vscode from "vscode";
import type { NamingUi } from "./namingFlow";

const NEW_LABEL = (name: string) => `New ${name}…`;

/** The quick pick and the text box of a name template (025 US5), shared by both create flows. */
export const namingUi: NamingUi = {
  async pickListValue(o) {
    type Row = vscode.QuickPickItem & { value?: string };
    const rows: Row[] = [
      ...o.values.map((v): Row => ({ label: v, value: v })),
      { label: "", kind: vscode.QuickPickItemKind.Separator },
      { label: NEW_LABEL(o.name), alwaysShow: true },
    ];
    const picked = await new Promise<Row | undefined>((resolve) => {
      const pick = vscode.window.createQuickPick<Row>();
      pick.title = o.title;
      pick.placeholder = `Choose the ${o.name}`;
      pick.ignoreFocusOut = true;
      pick.items = rows;
      const pre = rows.find((r) => r.value !== undefined && r.value === o.preselected);
      if (pre) pick.activeItems = [pre];
      let done = false;
      const finish = (r: Row | undefined) => {
        if (done) return;
        done = true;
        resolve(r);
        pick.dispose();
      };
      pick.onDidAccept(() => finish(pick.selectedItems[0]));
      pick.onDidHide(() => finish(undefined));
      pick.show();
    });
    if (!picked) return undefined;
    return picked.value === undefined ? { kind: "new" } : { kind: "value", value: picked.value };
  },
  inputText: (o) =>
    Promise.resolve(
      vscode.window.showInputBox({
        title: o.title,
        prompt: o.prompt,
        value: o.value,
        ignoreFocusOut: true,
      }),
    ),
};
