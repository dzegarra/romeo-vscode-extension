# Feature Specification: Connection and sign-in

**Feature**: `001-connection-and-sign-in` · **Created**: 2026-11-14 · **Status**: Draft · **Phase**: 1

**Input**: The extension must find the Azure DevOps organization and project to work with, sign the user in without getting in the way, and say clearly what is wrong when it cannot connect. It must work for teams whose code is in Azure Repos and for teams that only use Azure Boards (code on GitHub or elsewhere).

## User Scenarios & Testing

### User Story 1: Connect from an Azure Repos clone (Priority: P1)

A developer opens a folder cloned from Azure Repos. The extension finds the organization and the project from the remote, with no setting.

**Why this priority**: it is the most common case and the first thing a new user sees.

**Independent Test**: open a clone whose `origin` is any of the URL forms of API-ORG-3; the extension shows the organization and project names without asking.

**Acceptance Scenarios**:

1. **Given** a folder whose `origin` is `dzegarra@vs-ssh.visualstudio.com:v3/dzegarra/My%20Agile%20Project/ado-vscode-extension`, **When** the extension starts, **Then** it uses organization `dzegarra` and project `My Agile Project` (decoded).
2. **Given** a clone whose remotes are not loaded yet by the git extension, **When** the extension starts, **Then** it waits for them (with a time limit) and shows "Loading…", not an error.
3. **Given** settings that name an organization and a project, **When** the extension starts, **Then** the settings win over the remote.

### User Story 2: Connect without an Azure Repos clone (Priority: P1)

A developer whose code is on GitHub but whose team plans in Azure Boards, or who has no folder open, chooses the organization and the project once.

**Why this priority**: Boards is used without Repos by many teams; an extension for Boards must not require Azure Repos.

**Independent Test**: open a folder with a GitHub remote; the extension offers to choose an organization and a project; after the choice it works like story 1.

**Acceptance Scenarios**:

1. **Given** no Azure DevOps remote and no settings, **When** a view opens, **Then** it explains that no project is chosen and offers **Choose project…** and **Open settings**, instead of an error and Retry.
2. **Given** the user typed an organization name, **When** they choose **Choose project…**, **Then** the projects of that organization are listed and the choice is saved in the workspace settings.
3. **Given** the user is not signed in, **When** they choose **Choose project…** and type an organization, **Then** VS Code asks them to sign in with Microsoft, and after signing in the projects are listed; with a refused personal access token they are offered **Replace the token…** instead.

### User Story 3: Sign in once, never interrupted (Priority: P1)

The user signs in with their Microsoft account (Microsoft Entra or personal) through VS Code. Background refreshes never open a sign-in dialog.

**Why this priority**: an unexpected modal dialog every few minutes, from every window, makes the extension unusable.

**Independent Test**: sign in, then sign out in VS Code; the views show "Sign in" and no dialog opens until the user clicks it.

**Acceptance Scenarios**:

1. **Given** the user is not signed in, **When** a view refreshes in the background, **Then** no dialog opens and the view shows a **Sign in** button.
2. **Given** the user clicks **Sign in** and picks an account, **When** later requests run, **Then** they always use that account, even if VS Code knows other Microsoft accounts.
3. **Given** a token that expires in more than 5 minutes, **When** a request runs, **Then** it uses the token kept in memory without asking VS Code again.
4. **Given** a request answers 401, **When** the extension retries, **Then** it drops the token and tries once more with a new one, and only then reports "Sign in".

### User Story 4: Understand why it cannot connect (Priority: P2)

When the connection fails, the user sees the reason in words they can act on.

**Acceptance Scenarios**:

1. **Given** the organization refuses the user's Entra identity with the "has not been materialized" error (API-ORG-4), **When** a view loads, **Then** it says to open the organization once in a browser and sign in there, with a button that opens it.
2. **Given** a project name that does not exist or that the user cannot read, **When** a view loads, **Then** it says so and offers **Choose project…**.
3. **Given** the network is down, **When** a view loads, **Then** it shows the last data it had (if any) marked as not up to date, and retries later by itself.

### User Story 5: Personal access token as a fallback (Priority: P3)

A user whose account cannot sign in through VS Code (a guest identity that the organization does not accept, a policy that blocks the Microsoft sign-in) can store a personal access token.

**Acceptance Scenarios**:

1. **Given** the user runs **Use a personal access token…** and pastes one, **When** requests run, **Then** they use it, and it is stored only in VS Code's secret storage.
2. **Given** a stored token that Azure DevOps refuses, **When** a view loads, **Then** it says the token is refused or expired and offers to replace or remove it.

### Edge Cases

- A remote with `DefaultCollection` in the path, or a user name before the host (`https://user@dev.azure.com/…`).
- Several remotes: `origin` first; another remote only if `origin` is not Azure DevOps.
- A multi-root workspace with folders from different projects. [NEEDS CLARIFICATION: one project per window (the first folder's), or one per folder? Proposed: one per window, the first Azure DevOps folder, switchable.]
- The organization was renamed: the old `visualstudio.com` URL keeps working in git but the API answers on the new name. Not verified.
- The user is signed in to two accounts and the wrong one is used: the account is chosen by name (story 3, scenario 2).

## Requirements

### Functional Requirements

- **FR-001**: The extension MUST detect the organization and the project from the git remote for every URL form of API-ORG-3, decoding URL-encoded names.
- **FR-002**: Settings for organization and project MUST override the detection; when both are set the extension MUST NOT wait for git.
- **FR-003**: When git is still loading, the extension MUST wait for the repository's remotes up to a time limit (30 s) and show a loading state meanwhile, not an error.
- **FR-004**: Without an Azure DevOps remote or settings, every view MUST show one "no project chosen" state with **Choose project…** and **Open settings**.
- **FR-005**: **Choose project…** MUST list the projects of the organization and save the choice in the workspace settings.
- **FR-006**: The extension MUST work with one organization and one project per window at a time; work items of other projects are read only when a link points to them (005). [NEEDS CLARIFICATION: confirm one project per window for phase one.]
- **FR-007**: Requests MUST be authenticated with the VS Code Microsoft authentication provider and the Azure DevOps resource scope (`499b84ac-1321-427f-aa17-267ca6975798/.default`).
- **FR-008**: Only an explicit user action MAY open a sign-in dialog: the **Sign in** button or command, or **Choose project…** when listing the projects needs a sign-in. Background requests MUST NOT.
- **FR-009**: The chosen account MUST be remembered (id and name, shared by the windows) and always asked for by name.
- **FR-010**: A token MUST be kept in memory only, reused until 5 minutes before it expires, and dropped on a 401 followed by one retry.
- **FR-011**: The extension SHOULD accept a personal access token stored in VS Code's secret storage, used instead of the Microsoft sign-in while it is set. **Sign out** forgets the remembered account and deletes the stored token of the current organization; the Microsoft session stays in VS Code (removed from its Accounts menu).
- **FR-012**: The user's identity id MUST be read once per session (API-ORG-5) and used to recognise "me" in `System.AssignedTo` (by id, API-ORG-6).
- **FR-013**: Connection failures MUST be told apart and worded for action: not signed in, identity not accepted by the organization (API-ORG-4), project not found or not readable, no network, throttled (006).
- **FR-014**: Tokens MUST NOT appear in logs, error messages, the request log or any file (constitution VII).
- **FR-015**: Azure DevOps Server (on premises) is out of scope for phase one. [NEEDS CLARIFICATION: is Azure DevOps Server a goal at all? It changes URLs, API versions and sign-in.]

### Key Entities

- **Connection**: organization name, project name and id, how they were found (remote, settings, choice), the signed-in account (id, name) or the use of a token.
- **Me**: the signed-in identity: id, display name, unique name.

## Success Criteria

- **SC-001**: From a clone of any of the four test projects, the extension shows the project with no setting and no dialog.
- **SC-002**: Over a day of normal use, no sign-in dialog opens unless the user asked for it (**Sign in**, or **Choose project…** while signed out).
- **SC-003**: Every failure of FR-013 shows its own message and action, checked with a stub of each failure.

## Assumptions

- Azure DevOps Services (cloud) only.
- The VS Code Microsoft authentication provider can give tokens for both work or school and personal Microsoft accounts. The test organization refused an Entra token whose identity had not signed in through the browser (API-ORG-4); the personal access token path worked. The Microsoft sign-in path itself is not verified yet.
