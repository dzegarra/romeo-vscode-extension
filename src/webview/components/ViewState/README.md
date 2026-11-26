# ViewState

The whole view when there is nothing to list: loading, every connection state of spec 001, no team, no sprint.

## Props

`kind`: `loading` | `noProject` | `signIn` | `patRefused` | `identityNotAccepted` | `projectNotFound` | `offline` | `error` | `noTeam` | `noSprint`; `title`, `text`, `actions` (`{ label, variant, command? }[]`), `hint?`, `focusFirst`, `loadingLabel?` (the loading skeleton's accessible name, default "Loading your sprint work"); `onAction`.

## Actions

- noProject: **Choose project…**, Open settings
- signIn: **Sign in**, Use a personal access token
- patRefused: **Replace the token…**, Remove the token
- identityNotAccepted: **Open example-org**, Refresh, Use a personal access token
- projectNotFound: **Choose project…**
- offline: Retry now (and every minute by itself); error: Retry, with the server's message
- noTeam: **Choose teams…**; noSprint: Choose teams…

## Rules

A 48 px icon tile with a soft accent halo (danger halo for errors), a 15 px title, one line of help, full-width buttons. Loading is a skeleton of the sprint header and three cards. The first button takes focus when the state follows a user action.

## Behaviour

Errors are `role="alert"`, loading `aria-busy`.
