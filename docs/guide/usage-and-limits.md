# Usage and limits

How much Romeo asks of Azure DevOps, how to check it, and what it does to stay under the limit. Written for admins and for anyone who is told "your account was slowed down".

## The limit

Azure DevOps allows each user **200 TSTUs in any 5 minutes**. A TSTU is its unit of cost; every answer says what the request cost. A query costs about 0.07, reading 12 work items in one request about 0.03 to 0.06. Over the limit, Azure DevOps first delays requests, then answers 429 until the window has room again.

## What Romeo does about it

- It reads work items in batches, and only the fields and items it does not hold yet.
- It asks one question per project, "what changed since", on each refresh. When nothing changed that is 1 request, whatever views are open.
- Every view shares one copy of the work items, so a work item read for the sidebar is not read again for Details or the Planner.
- It saves that copy on disk and loads it at the next start, then asks only what changed.
- Several VS Code windows share one fetch per refresh, the pause after throttling and the saved copy.
- When Azure DevOps asks to slow down, Romeo pauses all your windows until it can ask again.

## Read the usage report

Run **Romeo: Show Azure DevOps usage**. It opens a Markdown report:

- **Limit**: the highest cost in 5 minutes today and in the last 7 days, and the current 5 minutes, each with its share of 200. Costs are added per whole minute, so this is five whole minutes, not Azure DevOps's sliding window to the second.
- **Requests per feature, all windows**: for the last 5 minutes, hour, day and 7 days, per feature: requests sent, failed, saved by cache, and cost in TSTU. It adds up every VS Code window you use on the organization, and it is kept when you restart.
- **Requests per feature** (this window): the last 60 minutes and the session, with the share the cache saved.
- **Requests per minute**, **Failures**, **Throttling** and **Disk cache**.
- **Views**: messages, sizes and renders per view. Only with the developer setting `romeo-azdo.diagnostics.measureViews` on.

The report holds no token, title or name.

## What it does not count

- Requests made outside Romeo with the same account: a browser, a script, another tool.
- A window that could not write its totals to the shared folder. The report then says it shows this window only.

Azure DevOps has its own usage page for an organization. For your full consumption, look there.

## A worked example

The costs are those measured on a test organization; your own organization may differ.

You work with the sidebar open and the default refresh of 120 seconds. Each refresh is one change check, a query of about 0.07 TSTU, when nothing changed. In 5 minutes that is 2.5 refreshes, about 0.18 TSTU, or 0.09% of 200. Opening a second VS Code window on the same organization does not double it: the windows share one fetch.

Edit a work item and the check finds it. Romeo reads that item again in one batch of 12 or fewer, about 0.03 to 0.06 more.

At that rate the idle refresh adds well under 1% of 200. To reach 200 with queries alone you would need about 2,600 of them in 5 minutes.

How to check on your own organization: run the report after an hour of work and read the **Limit** and **Requests per feature** sections. Your real peak depends on your teams and is not given here.

## Related guides

- [Troubleshooting](troubleshooting.md#see-the-requests-romeo-sends)
- [Privacy](privacy.md)
- [Settings](settings.md)
