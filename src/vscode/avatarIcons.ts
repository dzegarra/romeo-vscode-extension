import * as fsp from "node:fs/promises";
import * as vscode from "vscode";
import { avatarFileName, roundAvatarSvg } from "../core/avatars/roundSvg";

// Round photo icons for the QuickPick of Assign to… (spec 017): one SVG per person in the extension's global
// storage (`avatar-icons/`), written only when missing or changed. Without a photo there is none: the caller
// uses `$(account)`.

const FOLDER = "avatar-icons";

export class AvatarIcons {
  private folderReady: Promise<unknown> | undefined;

  constructor(private readonly storage: vscode.Uri) {}

  /**
   * The icon of a person: `photo` is the data URI from `AvatarStore.photos()`. `undefined` without a photo or when
   * the file cannot be written.
   */
  async iconFor(key: string, photo: string | undefined): Promise<vscode.Uri | undefined> {
    const svg = photo === undefined ? undefined : roundAvatarSvg(photo);
    if (svg === undefined) return undefined;
    const dir = vscode.Uri.joinPath(this.storage, FOLDER);
    const file = vscode.Uri.joinPath(dir, avatarFileName(key));
    try {
      this.folderReady ??= fsp.mkdir(dir.fsPath, { recursive: true });
      await this.folderReady;
      const current = await fsp.readFile(file.fsPath, "utf8").catch(() => undefined);
      if (current !== svg) await fsp.writeFile(file.fsPath, svg, "utf8");
      return file;
    } catch {
      this.folderReady = undefined;
      return undefined;
    }
  }
}
