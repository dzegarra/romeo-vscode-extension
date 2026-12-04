# Troubleshooting

This guide lists the messages you may see in Romeo and what to do about each one.

## Sign-in refused or cancelled

If you close the account picker, nothing happens and the sidebar stays on "Sign in to Azure DevOps". Select **Sign in** again.

If Azure DevOps refuses your Microsoft account, the sidebar shows the same screen. Try another account in the picker.

If you use a personal access token and see "Your access token was refused", the token is wrong or expired. Select **Replace the token…** or **Remove the token**. See [Getting started](getting-started.md) for the scopes.

Romeo never opens a sign-in window by itself in the background.

## Wrong account or organization not found

The sidebar may say "<organization> doesn't know this account yet". Open the organization once in a browser, sign in with the same account, then select **Refresh**. You can also select **Use a personal access token**.

If it says "Project not found", the project is not in the organization, or your account cannot read it. Select **Choose project…**.

If Romeo shows nothing but "Choose a project", the folder has no Azure DevOps remote. Pick a project, or set `romeo-azdo.organization` and `romeo-azdo.project`. In a workspace you do not trust, set them in your user settings.

For any other server error, the sidebar says "Something went wrong" with the message. The next refresh tries again, or select **Retry**.

## No team

"Pick the teams you work with" means you are not a member of any team in the project. Select **Choose teams…** and follow the teams whose sprints you want.

## No sprint

"No sprint running" means none of the teams you follow has a current sprint. Sprints are set per team in Azure DevOps. Select **Choose teams…** to follow another team, or set a sprint in Azure DevOps.

## Azure DevOps asked to slow down

Azure DevOps limits how fast you can ask. Romeo then pauses and shows "Azure DevOps asked to slow down" with the time of the next refresh. Wait. The pause is shared by all your VS Code windows. To ask less, raise `romeo-azdo.refresh.intervalSeconds`.

## You're offline

"You're offline" means Azure DevOps cannot be reached. Romeo tries again every minute. Select **Retry now** to try at once. When data is already on screen, a "Not up to date" banner shows the time of the last refresh.

## Some pull requests, builds or photos are missing

With a personal access token, check its scopes in [Getting started](getting-started.md). Missing Code scope hides pull requests. Missing Build scope hides CI status. Missing Graph scope shows initials instead of photos. Missing Analytics scope: sprint headers count with three queries per sprint.

## Fill field value does nothing or opens empty

See the table in [Fill field values](fill-field-values.md#troubleshooting): the note under the box says why, and the guide lists the usual causes.

## Use the usage report and the cache

Run **Romeo: Show Azure DevOps usage** to see failed requests, throttling and the disk cache. Run **Romeo: Clear the cache of Azure DevOps answers** if something looks stale, then **Refresh**. If it says "The cache could not be cleared", reload the window and try again.

When you report a problem, include the usage report. It has no tokens, titles or names. Open an issue at <https://github.com/dzegarra/romeo-vscode-extension/issues>.

## See the requests Romeo sends

Run **Romeo: Show the request log**. It offers to turn on the setting `romeo-azdo.diagnostics.logRequests`, which you can also set yourself. Romeo then writes one line per request in the **Romeo** channel of the Output panel: time, method, status, duration, the feature that asked, host and path. It never logs a token, a title or a query value. Turn on `romeo-azdo.diagnostics.logAnalytics` too to see, under the Analytics sprint-count request, the filter Romeo sent and the counts it got. **Romeo: Show Azure DevOps usage** gives the totals.

## Related guides

- [Getting started](getting-started.md)
- [Privacy](privacy.md)
- [Settings](settings.md)
