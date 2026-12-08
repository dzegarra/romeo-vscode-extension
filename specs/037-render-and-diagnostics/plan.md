# Implementation Plan: Rendering and diagnostics

**Branch**: `037-render-and-diagnostics` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/037-render-and-diagnostics/spec.md`; builds on [036](../036-data-layer/plan.md).

## Summary

Pages get a numbered channel, a Zustand store with structural sharing and, where it pays, patches; long lists draw only visible rows; the usage report gains the 5-minute peak against the limit, every range, every window and 7 days; the request log gains sizes, cache lines, the data layer's steps and opt-in bodies. The docs of 036 and 037 are written last from [guide-notes.md](guide-notes.md).

Order: measuring (FR-001) first, as the baseline; page channel and store; patches for the views the measures pick; virtual lists; report; log; docs.

## Technical Context

**Primary Dependencies** (new; reasons in Decisions): webview: `zustand`, `immer`, `jsondiffpatch`, `@tanstack/react-virtual`; host: `jsondiffpatch`; `@tanstack/query-core` (036) also in the webview bundle for `replaceEqualDeep` only.

**Storage**: usage totals per window as files in the shared folder of 006/FR-014 (`vscode/sharedRecordStore.ts`).

**Performance Goals**: SC-001–SC-004.

**Constraints**: strict webview CSP (the libraries inject no styles); Zustand, Immer, Virtual only in `src/webview`; `src/core` stays pure.

**Scale/Scope**: models up to a few hundred KB (Planner, Timeline), 500 rows, up to 5 windows per organization.

## Constitution Check

- II Unknown means silent: the report says what it cannot count (FR-010) instead of guessing. Pass.
- IV Request budget: no request added; the report reads files only. Pass.
- V Verified facts: API-LIM-1, API-LIM-4 verified. Not verified: Azure DevOps's own usage page (FR-010), checked on the test organization before the report names it.
- VI Pure logic: the report (`azdo/usageReport.ts`, already pure), the totals roll-up and the 5-minute peak are pure and tested; the patch planning (which views get patches) too.
- **VII Secrets: amended.** FR-014's opt-in bodies log holds content; the constitution's VII gets one sentence allowing it only behind a setting that is off by default and warns when turned on (version 1.5.0). The default log and the report keep VII as it was (FR-016).
- IX UI: no visible change; the report is Markdown, the log is text. "No UI" below.

## Project Structure

```text
src/
├── core/usage/                # pure: totals.ts (per-minute and per-hour roll-up, merge of windows, 7-day pruning), peak.ts (highest sliding 5 min)
├── azdo/
│   ├── requestLog.ts          # + size, cache lines with source, data-layer lines, bodies (opt-in)
│   ├── gateway.ts             # passes body and answer text to the log only when bodies are on
│   └── usageReport.ts         # + limit section, ranges (5 min, hour, today, 7 days), views section, what is not counted
├── store/usageTotals.ts       # writes this window's totals to the shared folder (once a minute, on deactivate), reads all windows
├── store/data/*.ts            # (036) emit cache and step lines through the request log
├── views/pageChannel.ts       # last model per page, numbered model/patch posts, resync, measures (FR-001)
├── views/*.ts                 # every view host posts through pageChannel
└── webview/
    ├── pageStore.ts           # Zustand store per page: model/patch, replaceEqualDeep, resync, render counts (FR-001)
    └── <view>/                # components read slices; rows memo; virtual lists in planner, capacity, timeline, team
docs/guide/                    # usage-and-limits.md (new), troubleshooting.md, privacy.md, settings.md
docs/architecture.md           # the page side
```

**Structure Decision**: the channel is one module used by every view host, so numbering, resync and measures are written once; the page store is one factory used by every page.

**UI**: No UI. Virtual lists change which rows are mounted, not how they look; every existing story is the reference (FR-015).

## Decisions

- **Measuring**: `pageChannel` counts bytes as the length of `JSON.stringify` of each message (only while the setting is on) and times the model build; the page counts renders of the components wrapped in a small `Profiler`, and posts them to the host each 10 s while the setting is on.
- **Page store**: Zustand store per page. A whole model goes through `replaceEqualDeep(previous, next)` (query-core), so unchanged parts keep their objects; components read with selectors (`useShallow` for lists) and rows are `memo`. A gap in `seq` posts `resync`. Rejected: React context with the whole model (every consumer re-renders).
- **Patches**: `jsondiffpatch` on the host (`objectHash` by `id`/`key`, so rows match by identity, arrays without moves detection beyond that), applied on the page inside Immer's `produce`, so only touched paths get new objects. Only for the views FR-001 picks (FR-004); the others post whole models. Rejected: Immer patches on the host (the builders return new objects, not drafts); binary messages (an encoding step replaces the copy).
- **Virtual lists**: `@tanstack/react-virtual` with `measureElement` where rows vary; the arrow layer keeps its geometry from the pure layout (it does not measure the DOM), so arrows to off-screen rows still draw; Home/End and reveal call `scrollToIndex` before focusing; drag auto-scroll keeps working because the scroller is the same element. Lists of up to 100 rows are not virtualized.
- **Totals across windows**: each window writes `usage/<org>/<window id>.json` (per-minute totals of the last hour, per-hour totals of 7 days, per feature: sent, failed, saved, cost) through the shared record's atomic write; the report merges all files of the organization, this window's from memory. Files untouched for 7 days are removed. Rejected: one shared file (two windows would overwrite each other); globalState (not shared by windows of other workspaces at once).
- **Peak**: highest cost in any sliding 5 minutes, from per-minute totals (a 5-minute window of whole minutes; the report says so).
- **Log**: the size is the answer's text length in bytes; cache lines come from 036's `reader` and from `DiskCache` hits with their source; bodies are logged after the response line, cut at 4 KB each, never a header; `diagnostics.logAnalytics` is removed and its lines come from the bodies log.
- **Docs**: the last implement chat writes them from guide-notes.md (FR-017), after a check of the real numbers for the worked example.

## Data

```ts
type UsageTotals = {
  version: 1;
  window: string;
  org: string;
  writtenAt: number;
  minutes: Record<string, Record<string, Count>>; // minute start (epoch ms) → feature → count, last 60
  hours: Record<string, Record<string, Count>>; // hour start → feature → count, last 168
  costs: Record<string, number>; // minute start → total cost, 7 days, only minutes with cost (the 5-min peak today and over 7 days, summed across windows)
};
type Count = { sent: number; failed: number; saved: number; cost: number };
type PageMessage =
  | { type: "model"; seq: number; model: unknown }
  | { type: "patch"; seq: number; base: number; delta: unknown };
```

## Messages

- Host → page, every view: `model` `{ seq, model }`, `patch` `{ seq, base, delta }` (replace each view's own `state`/`model` message).
- Page → host: `resync` `{ have?: number }`; `renders` `{ counts }` (only while measuring).
- Settings: `romeo-azdo.diagnostics.measureViews` (boolean, false; developer), `romeo-azdo.diagnostics.logBodies` (boolean, false). Removed: `romeo-azdo.diagnostics.logAnalytics`.

## Checks

1. With measuring on, open the sidebar, Details, Planner and Timeline: the report's Views section lists them (baseline before story 2, numbers after).
2. Change one card: the sidebar's message is a patch (if picked) and only that card re-renders (render counts).
3. Planner with 500 items: scroll to the end, Home/End, drag a card; arrows to off-screen items point right.
4. Two windows on the same organization, then a restart: the report's today and 7-day columns include both windows and the earlier session; the 5-minute peak shows a share of 200.
5. Log on, open Details on a sidebar card: a cache line and one request line with its size; bodies on: the warning shows, then bodies appear, cut at 4 KB.
6. The new guide and the changed guides read right against the built extension.
