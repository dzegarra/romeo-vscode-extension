# Privacy

This guide says what Romeo contacts, what it stores on your computer, and how to remove it.

## Who Romeo talks to

Romeo sends requests only to Azure DevOps, and to your own calendar if you connect it (see [Your calendar](#your-calendar)):

- `dev.azure.com`, for work items, sprints, pull requests and builds.
- `vssps.dev.azure.com`, for people's photos.
- `analytics.dev.azure.com`, for the whole-sprint counts in sprint headers.
- `{organization}.visualstudio.com`, only to load an image from your own organization that appears in a work item description.

Your token goes only to these Azure DevOps hosts. Links you select open in your browser. Git actions such as fetch and push use your local git, which talks to your remote as you configured it.

Microsoft sign-in is handled by VS Code, not by Romeo.

## Your calendar

Nothing about calendars is read until you run **Romeo: Connect my calendar…** and paste the private link of your calendar.

- **What the link gives**: whoever has it can read that whole calendar. Romeo downloads it, keeps only the dates that may be days off, and drops titles, descriptions, places and people at once. It never changes the calendar.
- **Where the link goes**: to its own address, and to `https` addresses that address redirects to. No Azure DevOps token or account detail goes with it.
- **When**: at most once every 24 hours, while the Capacity planner is visible. Also when you connect, refresh the planner or select **Retry**.
- **What is kept**: the link, the dates and the days you ignored, in VS Code's secret storage on this computer. They are never in your settings, never synced, and the logs never show the link.
- **How to remove it**: run **Romeo: Disconnect my calendar**. It deletes all of it at once; days off already added stay in Azure DevOps. Signing out of Azure DevOps and clearing the cache keep the calendar connected. If the link may have been seen by others, also reset it in your calendar's settings.

## Commands you configure

The optional Fill field values feature can run a shell command or a VS Code command that you put in `romeo-azdo.fill.fields`. They run on your computer, only in a trusted workspace and only when you choose Fill or move an item into a listed state. They receive the item's id, type, state and the field's reference name, and nothing else: no token and no added environment. What a command itself sends elsewhere is up to the command. See [Fill field values](fill-field-values.md#trust-and-safety).

## No telemetry

Romeo collects no usage data and sends no telemetry. Its pages load nothing from the internet.

## What is stored on disk

Romeo keeps a cache in VS Code's storage folder for the extension:

- Answers that can no longer change, such as the history of a work item up to a revision and the parts of closed pull requests. They are never tokens and never answers that can still change.
- People's photos. A photo is kept 7 days, a "no photo" answer 1 day and a failed request 1 hour. Photos take at most 10 MB.
- The saved copy: the titles and fields of the work items your views showed, per organization and project, for up to 7 days. It lets the views draw at once at the next start. Never a token.
- Usage totals: counts and costs per feature, per minute and hour, for 7 days. No content. They feed the usage report.
- Small records of the last refresh, so several VS Code windows share work and a pause after throttling.

The size of the main cache is limited by `romeo-azdo.cache.maxSizeMB` (100 MB by default, 10 to 500). Once a week Romeo removes the oldest entries above the limit.

VS Code also stores your choices for Romeo: the remembered account name, filters, "seen" marks, the Mine or Whole team choice and the timeline layout.

The access token and the list of work items are kept in memory only.

## Clear the cache

Run **Romeo: Clear the cache of Azure DevOps answers**. It deletes the cache, the saved copies, the usage totals, the shared records and the photos. Signing out and changing your Microsoft account also delete the saved copies. Your settings, filters and tokens are not touched. Turning off `romeo-azdo.avatars.showPhotos` also deletes the kept photos.

## Where tokens live

- Your Microsoft session lives in VS Code's own account store.
- A personal access token lives in VS Code's secret storage, one per organization.

## What Sign out does

**Romeo: Sign out** makes Romeo forget the account it remembered and its token in memory, and deletes the personal access token stored for the current organization. It does not remove:

- Your Microsoft session in VS Code. Remove it from the Accounts menu in the activity bar.
- A personal access token stored for another organization. Run **Romeo: Remove personal access token** there.

## See what Romeo sent

Run **Romeo: Show Azure DevOps usage** for a report of cost, requests, failures and throttling, and of the disk cache. See [Usage and limits](usage-and-limits.md). It contains no tokens, titles or names. The request log never holds content. The opt-in setting `romeo-azdo.diagnostics.logBodies` (with the request log on) is the only one that does: it also logs each request's query values, body and answer, cut at 4 KB. They hold titles, names and sprint and area paths; Romeo warns when you turn it on.

## Related guides

- [Usage and limits](usage-and-limits.md)
- [Settings](settings.md)
- [Troubleshooting](troubleshooting.md)
