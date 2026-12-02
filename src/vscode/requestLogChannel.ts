import * as vscode from "vscode";
import { formatRequestLine, type RequestLog } from "../azdo/requestLog";

// The request log in the Output panel (setting `diagnostics.logRequests`, off by default). While it is off,
// no line is built and no channel is created.

const SECTION = "romeo-azdo";
const SETTING = "diagnostics.logRequests";
const FULL_SETTING = `${SECTION}.${SETTING}`;

const ANALYTICS_SETTING = "diagnostics.logAnalytics";
const FULL_ANALYTICS_SETTING = `${SECTION}.${ANALYTICS_SETTING}`;

const analyticsEnabled = (): boolean =>
  vscode.workspace.getConfiguration(SECTION).get<boolean>(ANALYTICS_SETTING, false);

const logEnabled = (): boolean =>
  vscode.workspace.getConfiguration(SECTION).get<boolean>(SETTING, false);

export function registerRequestLog(log: RequestLog): vscode.Disposable[] {
  let channel: vscode.OutputChannel | undefined;
  const getChannel = () => (channel ??= vscode.window.createOutputChannel("Romeo"));
  const apply = () => {
    const on = logEnabled();
    log.setWriter(on ? (r) => getChannel().appendLine(formatRequestLine(r)) : undefined);
    log.setDetailWriter(
      on && analyticsEnabled()
        ? (lines) => lines.forEach((l) => getChannel().appendLine(l))
        : undefined,
    );
  };
  apply();

  return [
    {
      dispose: () => {
        log.setWriter(undefined);
        log.setDetailWriter(undefined);
        channel?.dispose();
        channel = undefined;
      },
    },
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(FULL_SETTING) || e.affectsConfiguration(FULL_ANALYTICS_SETTING))
        apply();
    }),
    vscode.commands.registerCommand("romeo-azdo.showRequestLog", () => {
      getChannel().show(true);
      if (logEnabled()) return;
      const turnOn = "Turn on";
      const open = "Show setting";
      void vscode.window
        .showInformationMessage(
          `Requests are not being logged. Turn on the setting ${FULL_SETTING} to log them.`,
          turnOn,
          open,
        )
        .then((choice) => {
          if (choice === turnOn) {
            void vscode.workspace
              .getConfiguration(SECTION)
              .update(SETTING, true, vscode.ConfigurationTarget.Global);
          } else if (choice === open) {
            void vscode.commands.executeCommand("workbench.action.openSettings", FULL_SETTING);
          }
        });
    }),
  ];
}
