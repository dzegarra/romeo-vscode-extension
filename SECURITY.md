# Security policy

## Supported versions

Only the latest pre-release of Romeo for Azure DevOps gets security fixes. Update before you report, if you can.

## Report a vulnerability

Report it privately with [GitHub private vulnerability reporting](https://github.com/dzegarra/romeo-vscode-extension/security/advisories/new). Do not open a public issue for a security problem.

Please include:

- What the problem is and what it lets someone do.
- The steps to reproduce it.
- The extension version, VS Code version and operating system.
- Any logs or screenshots, with organization and project names removed. Never include a token.

Romeo is a free-time project with a single maintainer. I answer on a best-effort basis, normally within 14 days.

## What to know about Romeo

- Romeo sends requests only to Azure DevOps. It has no telemetry.
- Your Microsoft session stays in VS Code's account store. A personal access token is kept in VS Code's secret storage, one per organization, and is sent only to Azure DevOps.
- See the [privacy guide](https://github.com/dzegarra/romeo-vscode-extension/blob/main/docs/guide/privacy.md) for the full list of hosts and what is stored on disk.
