# Fill field values

**Fill field value…** writes a value into a field of a work item, taken from somewhere else: the newest version of a package, the build number of a pipeline's last successful run, or the output of a command. A typical use is the Integration Build field (`Microsoft.VSTS.Build.IntegrationBuild`) of a bug that was just fixed.

It is **off by default**. With no entry in `romeo-azdo.fill.fields` Romeo adds no menu item, makes no request and runs nothing. Every setting is listed in [Settings](settings.md#team-rules).

## Where Fill shows

- **Right-click menu.** On a work item, **Fill field value…** appears when an entry applies: the item's type is one the entry names (or the entry names none), the type has the field, and the field is empty. With several entries, Romeo asks which field to fill.
- **Fix a broken team rule….** When `rules.requiredFields` flags an empty field and an entry fills that field, the fix list offers **Fill _field_**. See [Team rules](team-rules.md#fix-a-broken-team-rule).
- **After a state move.** When you move an item into a state an entry lists in `states`, the box opens at once. Press `Esc` and the item stays moved.

Fill never writes by itself. It reads the source, shows the proposed value in an input box with a note saying where the value came from, and asks first. You can edit the value before you confirm. If the source gives nothing, the box opens empty and the note says why.

## A starter that pairs with a rule

Flag a fixed bug whose Integration Build field is empty, and let Fill correct it in one step:

```json
{
  "romeo-azdo.rules.requiredFields": [
    {
      "types": ["Bug"],
      "states": ["Resolved"],
      "referenceNames": ["Microsoft.VSTS.Build.IntegrationBuild"]
    }
  ],
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "types": ["Bug"],
      "states": ["Resolved"],
      "source": { "pipeline": "Build main" }
    }
  ]
}
```

The names of types, states, feeds and pipelines must be the ones of your project.

`referenceName` is the field's **reference name**, such as `Microsoft.VSTS.Build.IntegrationBuild`. It is never the label you see on the work item form: a process can label the same field "Integrated in Build" or anything else, and Romeo does not match labels. Messages, prompts and alerts do show the label, so you read "Integrated in Build" there.

To find a reference name, run **Romeo: Open glossary**, open **Work item types**, unfold the work item type (or search for the label you know) and use the copy button next to the **Reference name**. See [Find reference names](settings.md#find-reference-names). An entry whose `referenceName` is not a reference name of the type is ignored for that type, and Romeo logs it once in the **Romeo** output channel.

## The entry

Every entry has `referenceName` and `source`, and these optional keys:

| Key                 | What it does                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `types`             | Work item types the entry applies to. Empty matches any.                                                        |
| `states`            | States into which a move offers Fill. Empty matches any.                                                        |
| `suffix`            | Text added to the value, unless the value already ends with it (`"2026.10.3"` and `"+"` give `2026.10.3+`).     |
| `clearWhenReopened` | `true`: offer to clear the field when the item moves back. See [Clear a reopened item](#clear-a-reopened-item). |

If two entries name the same field, the first one in the list wins. An entry that is not valid (no `referenceName`, no or unknown source) is ignored and logged once in the **Romeo** output channel.

## Package

Proposes the newest published version of a package in an Azure Artifacts feed. Versions that were deleted are skipped.

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "types": ["Bug"],
      "states": ["Resolved"],
      "suffix": "+",
      "source": { "package": { "feed": "my-feed", "name": "my-package", "protocol": "upack" } }
    }
  ]
}
```

- `feed` and `name` are required. `protocol` (`upack`, `npm`, `nuget`…) narrows the search and is optional.
- **Proposed value:** the newest version plus the suffix, for example `2026.10.3+`. The note reads: Last published version of "my-package" in the feed "my-feed" is 2026.10.3.
- **On failure** the box opens empty. The note says either `Could not read the feed "my-feed" (no access or no such feed)` or `No published version of "my-package" in the feed "my-feed"`.
- Your token needs the Packaging (Read) scope. See [Permissions](#permissions).

## Pipeline

Proposes the build number of the last succeeded run of a pipeline on one branch.

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "types": ["Bug"],
      "states": ["Resolved"],
      "source": { "pipeline": "Build main", "branch": "main" }
    }
  ]
}
```

- `pipeline` is a name or a numeric id. `branch` is optional: without it Romeo uses the base branch of the pipeline's repository (see `ci.baseBranch` in [Settings](settings.md)), then the pipeline's default branch.
- **Proposed value:** the build number plus the suffix. The note reads: Build number of the last successful run of "Build main" on main.
- **On failure** the box opens empty. The note says `Could not read the pipeline "Build main" (no access or not found)`, `No successful run of the pipeline "Build main" on main`, or that there is no branch to read and you should name one.

## Command

Runs a command in your shell and proposes the first non-empty line it prints. Use it for anything a script can tell: a version in a file, a git tag, an internal tool.

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "states": ["Resolved"],
      "source": { "command": "git describe --tags --abbrev=0", "cwd": "." }
    }
  ]
}
```

- `command` is required. `cwd` is optional and relative to the work item's workspace folder; without it the folder itself is used.
- It runs with `/bin/sh -c` on macOS and Linux, and with `cmd.exe` on Windows, and is stopped after 10 seconds.
- **Proposed value:** the first non-empty line of the output plus the suffix. The note reads: From `git describe --tags --abbrev=0`.
- **On failure** the box opens empty, and the note always names the command: `` `…` failed: <first line of its error> ``, `` `…` timed out `` or `` `…` printed nothing ``. The command is never run again behind your back.

### Placeholders

These are replaced in the command line, in `command` only, and each value is quoted for the shell, so a title or state with spaces or quotes cannot break the command:

| Placeholder       | Becomes                                       |
| ----------------- | --------------------------------------------- |
| `{id}`            | The work item id.                             |
| `{type}`          | Its type, such as `Bug`.                      |
| `{state}`         | Its state.                                    |
| `{referenceName}` | The reference name of the field being filled. |

Do not add quotes of your own around a placeholder. Example, calling a script in the repository on macOS and Linux (POSIX shell):

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "source": { "command": "./scripts/build-of-item.sh {id} {state}" }
    }
  ]
}
```

```sh
#!/bin/sh
# scripts/build-of-item.sh <id> <state>
echo "build for item $1 ($2): $(git rev-parse --short HEAD)"
```

The same on Windows, calling a PowerShell script:

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "source": {
        "command": "powershell -NoProfile -File scripts\\build-of-item.ps1 {id} {state}"
      }
    }
  ]
}
```

```powershell
# scripts\build-of-item.ps1 <id> <state>
param([string]$Id, [string]$State)
"build for item $Id ($State): $(git rev-parse --short HEAD)"
```

## VS Code command

Runs a VS Code command (yours, or from another extension) and proposes the text or number it returns.

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "states": ["Resolved"],
      "source": {
        "vscodeCommand": "myExtension.currentBuild",
        "args": ["{id}", { "state": "{state}" }]
      }
    }
  ]
}
```

- `vscodeCommand` is the command id; `args` is optional. The placeholders above work in every text of `args`, also inside lists and objects.
- **Proposed value:** the returned text or number plus the suffix. The note reads: From the command `myExtension.currentBuild`.
- **On failure** the box opens empty. The note says the command is not registered, that it failed with its message, or that it returned no text. Romeo's own commands (`romeo-azdo.*`) are refused.

## Clear a reopened item

Set `clearWhenReopened` to `true` on an entry and Romeo watches for an item that moves **back**: a bug that was integrated and is reopened no longer has a valid build number.

```json
{
  "romeo-azdo.fill.fields": [
    {
      "referenceName": "Microsoft.VSTS.Build.IntegrationBuild",
      "types": ["Bug"],
      "states": ["Resolved"],
      "clearWhenReopened": true,
      "source": { "pipeline": "Build main" }
    }
  ]
}
```

"Back" is decided by the order of the type's states, so it works in any process. States are ordered by category first (Proposed, In progress, Resolved, Completed), then, inside a category, in the order of the states in the process (**Organization settings → Process → _type_ → States**). An item is reopened when its new state comes **before** the earliest of the entry's `states`. In the example, a move from Resolved back to Active or New counts. With `"states": ["Ready to test"]` and Committed listed before Ready to test in the same category, a move back to Committed counts too. A move forward and a move to Removed do not.

A reopened item with a filled field shows a team alert, and its fix **Clear _field_** asks first, then empties the field. If someone edited the field in the meantime, Romeo writes nothing.

## Trust and safety

- Command sources run only in a **trusted workspace**. In a workspace you did not trust, the box opens empty with the note "Runs only in a trusted workspace".
- Nothing runs in the background. A command or VS Code command runs only after you choose Fill or move an item into a listed state, and never on a timer.
- A command gets only the item's id, type, state and the field's reference name, as placeholders. Romeo adds nothing to its environment and never hands it your token.
- The note names what ran, and the box always lets you edit or cancel before anything is written.
- Read what a repository's `.vscode/settings.json` runs before you trust the workspace: a command entry is code.

## Permissions

- **Package source:** the personal access token needs Packaging (Read). Without it, Romeo opens the box empty and says it could not read the feed. A Microsoft sign-in needs no extra setup.
- **Pipeline source:** Build (Read), which Romeo already uses for CI status.
- **Writing the field:** Work Items (Read & write).

See [Getting started](getting-started.md) for the full list of scopes.

## Troubleshooting

| What you see                                                | Why, and what to do                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No **Fill field value…** in the menu, or no **Clear** alert | `referenceName` is not the field's reference name (a form label such as "Integrated in Build" never matches; the **Romeo** output channel says so), no entry names the item's type, the field already has a value, or `fill.fields` is empty. Copy the reference name from **Romeo: Open glossary**. |
| The box opens empty                                         | The source gave nothing. Read the note under the box: it says why.                                                                                                                                                                                                                                   |
| "Could not read the feed"                                   | The feed name is wrong, or the token lacks Packaging (Read). See [Permissions](#permissions).                                                                                                                                                                                                        |
| "No successful run of the pipeline"                         | The pipeline has no succeeded run on that branch. Set `branch`, or check the pipeline name.                                                                                                                                                                                                          |
| "Runs only in a trusted workspace"                          | Trust the workspace (VS Code: Manage Workspace Trust), or use a package or pipeline source.                                                                                                                                                                                                          |
| `` `…` timed out ``                                         | The command took more than 10 seconds. Make it faster; it must not wait for input.                                                                                                                                                                                                                   |
| `` `…` failed: … not found ``                               | The shell cannot find the program. Use a path relative to `cwd`, and check `PATH` in VS Code's environment.                                                                                                                                                                                          |
| "The command … is not registered"                           | The extension that provides it is not installed or not active yet.                                                                                                                                                                                                                                   |
| The box does not open after a state move                    | The new state is not in the entry's `states`, or the field is not empty.                                                                                                                                                                                                                             |
| An entry has no effect                                      | It is not valid or another entry for the same field comes first. See the **Romeo** output channel.                                                                                                                                                                                                   |

## Related guides

- [Team rules](team-rules.md)
- [Settings](settings.md)
- [Privacy](privacy.md)
- [Troubleshooting](troubleshooting.md)
