# Quickstart: checking the read slice of 008

## Automated

```bash
npx vitest run src/core/pullRequests src/store/pullRequestStore.test.ts
```

Expected, on the recorded seed of each project (`test/fixtures/<project>/pullRequests/`):

| Branch (R1 of the project)    | Status id                 | CI             | Nothing blocks |
| ----------------------------- | ------------------------- | -------------- | -------------- |
| `sidebar/<R1>-draft`          | `draft`                   | none or queued | no             |
| `sidebar/<R1>-ci-fail`        | `ci` ("CI failed")        | `failed`       | no             |
| `sidebar/<R1>-ci-slow`        | `ci` ("CI running")       | `running`      | no             |
| `sidebar/<R1>-ci-pass`        | `approvals`               | `succeeded`    | no             |
| `sidebar/<R1>-waiting-author` | `changesRequested`        | `succeeded`    | no             |
| `sidebar/<R1>-ship`           | `ready`                   | `succeeded`    | yes            |
| `sidebar/<R1>-auto-complete`  | `ci` while its build runs | `running`      | no             |
| `sidebar/<R1>-merged-kept`    | `completed`               | `succeeded`    | —              |

The store: an idle cycle makes 1 request per project; details are read once per change; a closed linked PR is read once.

## By hand (F5, after 010 T041)

1. Connect to `My Scrum project`, show the sidebar.
2. **Show request log**: per cycle one `pullrequests?searchCriteria.status=active` request; evaluations and threads only after a PR changes.
3. Vote on `sidebar/24-ci-pass` in the browser: within one cycle its status moves to `ready`.
