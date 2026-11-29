import * as vscode from "vscode";

// The read-only documents of "Why did the CI fail?" (008 FR-005): scheme `romeo-azdo-ci`, content kept in
// memory only for the documents opened, never written to disk.

export const CI_SCHEME = "romeo-azdo-ci";

export class CiLogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {
  private readonly contents = new Map<string, string>();
  private readonly changed = new vscode.EventEmitter<vscode.Uri>();
  readonly onDidChange = this.changed.event;

  /** Keeps `content` under `name` and returns the document's uri. */
  set(name: string, content: string): vscode.Uri {
    const uri = vscode.Uri.from({ scheme: CI_SCHEME, path: `/${name}` });
    this.contents.set(uri.toString(), content);
    this.changed.fire(uri);
    return uri;
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.contents.get(uri.toString()) ?? "";
  }

  dispose(): void {
    this.contents.clear();
    this.changed.dispose();
  }
}
