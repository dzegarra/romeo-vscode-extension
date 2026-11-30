// Rebuilds the .vsix, uninstalls the installed copy (if any) and installs the new package in VS Code.
// Usage: npm run reinstall (does not run `npm run check`). In WSL / remote sessions `code` is the remote CLI, so the
// extension is installed in the remote extension host, where it runs. Then run "Developer: Reload Window".
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// On Windows `code` and `npm` are .cmd files, which need a shell
const shell = process.platform === "win32";

function run(command, args) {
  execFileSync(command, args, { stdio: "inherit", shell });
}

function output(command, args) {
  return execFileSync(command, args, { encoding: "utf8", shell });
}

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const extensionId = `${pkg.publisher}.${pkg.name}`;
const vsix = `${pkg.name}-${pkg.version}.vsix`;

// A failed build must not leave the previous package behind to be installed
rmSync(vsix, { force: true });
run("npm", ["run", "package"]);
if (!existsSync(vsix)) {
  throw new Error(`${vsix} was not built`);
}

const installed = output("code", ["--list-extensions"])
  .split(/\r?\n/)
  .some((id) => id.trim().toLowerCase() === extensionId.toLowerCase());
if (installed) {
  run("code", ["--uninstall-extension", extensionId]);
}
run("code", ["--install-extension", vsix, "--force"]);

// `code --install-extension` installs in the Default profile only (the CLI has no working --profile option in remote
// sessions), so a window that uses another profile does not see the extension. Marking it application-scoped (the
// "Apply Extension to all Profiles" action) makes it visible in every profile.
const extensionDirs = [
  process.env.VSCODE_EXTENSIONS,
  process.env.VSCODE_AGENT_FOLDER && join(process.env.VSCODE_AGENT_FOLDER, "extensions"),
  join(homedir(), ".vscode-server", "extensions"),
  join(homedir(), ".vscode", "extensions"),
].filter(Boolean);
for (const dir of new Set(extensionDirs)) {
  const manifest = join(dir, "extensions.json");
  if (!existsSync(manifest)) {
    continue;
  }
  const entries = JSON.parse(readFileSync(manifest, "utf8"));
  const entry = entries.find((e) => e.identifier?.id?.toLowerCase() === extensionId.toLowerCase());
  if (entry && !entry.metadata?.isApplicationScoped) {
    entry.metadata = { ...entry.metadata, isApplicationScoped: true };
    writeFileSync(manifest, JSON.stringify(entries));
  }
}

const version = output("code", ["--list-extensions", "--show-versions"])
  .split(/\r?\n/)
  .find((line) => line.toLowerCase().startsWith(`${extensionId.toLowerCase()}@`));
console.log(
  `\nInstalled ${version ?? extensionId}. Run "Developer: Reload Window" in every open window to load it.`,
);
