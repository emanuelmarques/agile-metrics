# agile-metrics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web application that syncs Jira Cloud work history and shows flow metrics, dashboards and insights.

**Architecture:** npm workspaces with `core` (pure metric functions), `server` (Fastify, SQLite, Jira sync; runs TypeScript directly on Node 24) and `web` (React, ECharts). The server serves raw items; the browser derives every metric with `core`.

**Tech Stack:** Node 24, TypeScript, Fastify, `node:sqlite`, React, Vite, Apache ECharts, Vitest, Playwright.

**Spec:** [design](../specs/2026-12-16-agile-metrics-design.md) and [features](../../features.md)

## Global Constraints

- Interface and documentation in English. No competitor or vendor product names in any tracked file.
- Server listens on `127.0.0.1`, port 4680 (env `PORT`); rejects foreign `Host`/`Origin`.
- Token encrypted with DPAPI (CurrentUser); never returned to the browser or logged; only last 4 shown.
- Jira address must be `https://*.atlassian.net`; the client never follows redirects.
- The app only reads from Jira.
- Data lives in `data/` (env `DATA_DIR`), ignored by Git.
- Server and core use erasable TypeScript only (no enums, no parameter properties) and `.ts` import extensions.
- Defaults: history 12 months; epics and sub-tasks excluded; discard resolutions `Won't Do, Duplicate, Cancelled, Declined, Cannot Reproduce`; stalled after 7 days; 10 000 Monte Carlo trials; auto sync when older than 4 hours; expiry warning 14 days before.

## Review Focus

- A data set with no finished items (or no items): every view shows an empty state, no `NaN`, no crash. (Tasks 6, 7, 9)
- An item reopened after being done: it is WIP again, with no finish date. (Task 5)
- History entries arriving out of order or with mixed timestamp formats: same dates as sorted input. (Tasks 3, 5)
- A daylight-saving change between start and finish: cycle time stays a whole, correct number of days. (Task 1)
- Jira failing halfway through a sync (429 without `Retry-After`, network drop): previous data is intact. (Task 3)

## File Structure

```
package.json  tsconfig.base.json  .gitignore  .gitattributes  start.cmd  README.md
packages/core/src/    types.ts days.ts derive.ts stages.ts filters.ts mapping.ts
                      percentiles.ts flow.ts forecast.ts behaviour.ts breakdown.ts insights.ts index.ts
packages/server/src/  index.ts app.ts security.ts secrets.ts store.ts
                      jira/client.ts jira/sync.ts jira/normalize.ts demo.ts
                      routes/{connection,jira,datasets}.ts
packages/web/src/     main.tsx App.tsx api.ts state.tsx styles.css
                      components/{Chart,ControlsBar,ItemsDialog,Insights,ViewFrame}.tsx
                      views/<one file per menu entry>.tsx  setup/{Connection,DataSets,Mapping}.tsx
e2e/                  views.spec.ts
```

---

### Task 1: Workspace, shared types and calendar days

**Files:** root config files, `packages/core/src/{types,days,index}.ts`; test `packages/core/test/days.test.ts`

**Produces:**
```ts
type StageKind = 'not_started' | 'active' | 'done'
interface Stage { id: string; name: string; kind: StageKind; queue: boolean; statusIds: string[] }
interface Mapping { stages: Stage[]; discardedStatusIds: string[]; discardedResolutions: string[] }
interface StatusChange { at: string; from: string; to: string }
interface FlagChange { at: string; flagged: boolean }
interface RawItem { id: string; key: string; summary: string; url: string; type: string; typeLevel: number;
  priority: string; labels: string[]; components: string[]; fixVersions: string[]; assignee: string;
  custom: Record<string, string[]>; created: string; statusId: string; resolution: string;
  statusChanges: StatusChange[]; flagChanges: FlagChange[] }
type Source = { kind: 'board'; boardId: number; useSubFilter: boolean } | { kind: 'filter'; filterId: string }
  | { kind: 'jql'; jql: string } | { kind: 'project'; projectKey: string } | { kind: 'demo' }
type History = { kind: 'months'; months: number } | { kind: 'since'; date: string } | { kind: 'all' }
interface JiraStatus { id: string; name: string; category: 'new' | 'indeterminate' | 'done' }
interface DataSet { id: string; name: string; source: Source; history: History;
  excludedTypes: string[] | null; customFields: { id: string; name: string }[];
  mapping: Mapping | null; lastSync: string | null }
type Day = number                       // whole days since 1970-01-01 in local time
toDay(iso: string | number | Date): Day
dayToIso(day: Day): string              // yyyy-mm-dd
historyStart(history: History, today: Day): Day | null
```

- [ ] Write tests: `toDay` of 23:30 and 00:30 local differ by 1; `toDay('2026-03-30T12:00') - toDay('2026-03-27T12:00') === 3` (spans a European clock change, run with `TZ=Europe/Lisbon`); `historyStart({kind:'all'}, t) === null`; `{kind:'months',months:12}` gives the same date one year earlier.
- [ ] Scaffold workspaces, install dependencies, implement, `npm test` passes, commit.

### Task 2: Server foundation and connection

**Files:** `packages/server/src/{index,app,security,secrets,store}.ts`, `jira/client.ts`, `routes/connection.ts`; tests in `packages/server/test/`

**Produces:**
```ts
interface SecretBox { seal(plain: string): Promise<string>; open(sealed: string): Promise<string> }
dpapiSecretBox(): SecretBox             // PowerShell ProtectedData, secret passed on stdin
openStore(dir: string): Store           // connection, datasets, items, views; replaceItems(datasetId, items, syncedAt) is one transaction
buildApp(deps: { store: Store; secrets: SecretBox; fetch: typeof fetch; port: number; webDir?: string }): FastifyInstance
validateSiteUrl(input: string): string  // returns origin, throws Error with a user message
interface Connection { siteUrl: string; email: string; token: string; apiBase: string; expiresOn: string | null }
detectApiBase(input: {siteUrl,email,token}, fetch): Promise<{ apiBase: string; userName: string }>
```
Routes: `GET /api/connection` → `{configured, siteUrl, email, tokenLast4, expiresOn}`; `PUT /api/connection` (tests, then saves, returns `userName`); `DELETE /api/connection` (removes connection and data).

- [ ] Tests: `validateSiteUrl` rejects `http://x.atlassian.net`, `https://evil.com`, `https://x.atlassian.net.evil.com`, `https://u@x.atlassian.net`; a request with `Host: evil.com` gets 403; a foreign `Origin` gets 403; after `PUT`, the `GET` body and the database file contain no token text; `detectApiBase` falls back to `https://api.atlassian.com/ex/jira/{cloudId}` when the site answers 401 and `/_edge/tenant_info` gives a `cloudId`; bad credentials return 401 with message `Jira rejected the email or token`.
- [ ] Test `dpapiSecretBox` round trip on this machine (skipped off Windows).
- [ ] Implement, tests pass, commit.

### Task 3: Jira client and sync

**Files:** `jira/{client,sync,normalize}.ts`, `routes/{jira,datasets}.ts`; tests with a fake `fetch` Jira

**Produces:**
```ts
class JiraError extends Error { status: number }
createJiraClient(conn: Connection, fetch, sleep): { get(path, query?), post(path, body) }   // retries 429/503, 5 attempts, honours Retry-After, else 1,2,4,8 s
buildJql(dataset: DataSet, board: BoardConfig | null, today: Day): string
normalizeItem(issue, changes, ctx): RawItem            // sorts changes by time; accepts ISO or epoch ms
syncDataSet(deps, datasetId, onProgress: (done: number, total: number, phase: string) => void): Promise<void>
```
Sync: search `POST /rest/api/3/search/jql` (`nextPageToken`), history `POST /rest/api/3/changelog/bulkfetch` with per-issue `GET /issue/{key}/changelog` fallback on 404/405. Incremental adds `AND updated >= -<minutes since last sync + 60>m`; then a key-only search removes vanished items and fetches missing ones. Full sync when source or history changed.
Routes: `GET /api/jira/{boards,projects,filters,statuses,fields}`; `GET/POST /api/datasets`, `PUT/DELETE /api/datasets/:id`; `POST/GET /api/datasets/:id/sync`; `GET /api/datasets/:id/items` → `{items, statuses, boardColumns}`.

- [ ] Tests: two search pages are both read; 429 with `Retry-After: 2` sleeps 2000 and retries; 429 without it sleeps 1000; changelog fallback used on 404; a failure on page 2 rejects and leaves the stored items unchanged; incremental sync removes a key that no longer matches; out-of-order changes are stored sorted; `buildJql` for `{kind:'all'}` has no `updated` clause, for months has `(statusCategory != Done OR updated >= "yyyy-mm-dd")`, and strips `ORDER BY` from user JQL.
- [ ] Implement, tests pass, commit.

### Task 4: Sample data

**Files:** `server/src/demo.ts`; route `POST /api/demo`; test `demo.test.ts`

**Produces:** `demoData(today: Day): { dataset: DataSet; items: RawItem[]; statuses: JiraStatus[] }` — deterministic; about 9 months; stages Backlog, Analysis, In Progress, Ready for Review (queue), Testing, Done; includes blocked, discarded, stalled items, a sub-task and an epic.

- [ ] Tests: two calls with the same day are deeply equal; ≥ 250 items; ≥ 150 finished; ≥ 5 in progress; at least one of each special case; no date after `today`.
- [ ] Implement, commit.

### Task 5: Core derivation, stages, filters, periods, suggested mapping

**Files:** `core/src/{derive,stages,filters,mapping}.ts`; tests alongside

**Produces:**
```ts
interface Item { raw: RawItem; stageDates: (Day | null)[]; start: Day | null; end: Day | null; endAt: number | null;
  stageBeforeDone: number | null; lastMoved: Day; blocked: Set<Day>; blockedNow: boolean }
derive(items: RawItem[], mapping: Mapping, opts: { today: Day; historyStart: Day | null; excludedTypes: string[] | null }):
  { items: Item[]; discarded: RawItem[]; unmapped: RawItem[] }
stageOn(item: Item, day: Day): number | null          // owner of that day, per spec section 7
daysPerStage(item: Item, today: Day): number[]
mappingProblem(mapping: Mapping): string | null       // needs an active and a done stage
withHiddenStages(mapping: Mapping, hidden: string[]): Mapping
type Filter = Record<string, string[]>                // field -> allowed values
fieldValues(raw: RawItem, field: string): string[]    // type, priority, assignee, labels, components, fixVersions, custom:<name>
applyFilter(items: Item[], filter: Filter): Item[]
type Period = { kind: 'fixed'; from: Day; to: Day } | { kind: 'last30' | 'thisMonth' | 'previousMonth' | 'thisYear' | 'all' }
resolvePeriod(period: Period, today: Day, items: Item[]): { from: Day; to: Day }
suggestMapping(statuses: JiraStatus[], items: RawItem[], columns: { name: string; statusIds: string[] }[] | null): Mapping
```

- [ ] Tests (stages Backlog, Dev, Test, Done; days relative to d0): Dev d1, Test d4, Done d6 → start d1, end d6, `daysPerStage` Dev 3 Test 3 (sum = cycle time 6); Backlog→Done on d5 → start = end = d5; Dev d1, Test d3, back to Dev d5 → no Test date, d3 owned by Dev; reopened from Done to Dev → `end === null`; created directly in Dev → start = creation day; current status unmapped → in `unmapped`; resolution `Duplicate` → in `discarded`; flag set and cleared the same day → no blocked days; set d1 cleared d3 → 3 days; finished before `historyStart` → absent; `typeLevel !== 0` absent when `excludedTypes` is null; hiding a middle stage merges its statuses upward; hiding the last stage makes the previous one `done`; shuffled `statusChanges` give the same result.
- [ ] Implement, tests pass, commit.

### Task 6: Core flow metrics

**Files:** `core/src/{percentiles,flow}.ts`; tests alongside

**Produces:**
```ts
percentileAtMost(values: number[], p: number): number | null
percentileAtLeast(values: number[], p: number): number | null
cycleTime(item: Item, includeBlocked: boolean): number | null           // end-start+1; without blocked, minimum 1
cycleTimes(items, range, includeBlocked): { item: Item; end: Day; days: number }[]
agingWip(items, stageCount, asOf): { item: Item; stage: number; age: number }[]
paceBands(items, stageCount): number[][] | null                          // per stage [p50,p70,p85,p95]; null under 10 finished
wipByDay(items, from, to): { day: Day; items: Item[]; totalAge: number }[]
throughputByDay(items, from, to): { day: Day; items: Item[] }[]
bucket(series, unit: 'day'|'week'|'month'): { day: Day; count: number; items: Item[] }[]
movingAverage(values: number[], window: number): (number | null)[]
cfd(items, stageCount, from, to): { day: Day; entered: number[] }[]
cfdSummary(items, stageCount, from, to): { arrivalRate: number; throughput: number; averageWip: number; cycleTime: number | null; perStage: { wip: number; cycleTime: number | null }[] }
```

- [ ] Tests: for 1..10, `percentileAtMost(85) === 9`, `percentileAtLeast(85) === 2`; empty input → `null` everywhere, never `NaN`; an item finished on day d is not in WIP on d; `movingAverage([2,4,6],2)` is `[null,3,5]`; `cfd` counts never decrease with stage order reversed (`entered[k] >= entered[k+1]`).
- [ ] Implement, tests pass, commit.

### Task 7: Core forecasts, behaviour, breakdowns, insights

**Files:** `core/src/{forecast,behaviour,breakdown,insights}.ts`; tests alongside

**Produces:**
```ts
throughputSamples(items, from, to, today, historyStart): number[]
howMany(i: { samples: number[]; days: number; trials: number; scale: number }): Forecast   // Forecast = { outcomes: {value,count}[]; at(p): number } | { error: string }
when(i: { samples: number[]; startDay: Day; items: number | [number, number]; trials: number; scale: number }): Forecast   // values are Days
processBehaviour(points: { days: number }[], baseline?: [number, number]): { mean, upper, lower, sigma, mrMean, mrUpper, mr: number[], signals: { index: number; rule: 'large'|'moderate'|'moderateSustained'|'smallSustained' }[] } | null
flowEfficiency(items, stages, opts: { blockedIsIdle: boolean; queueStageIds: string[]; includeZero: boolean; includeShort: boolean }): { values: { item: Item; percent: number }[]; average: number | null }
heatMap(items, stageCount, field, today): { rows: string[]; days: number[][]; items: Item[][][] }
histogram(values: number[]): { value: number; count: number }[]
insightsFor(view: ViewId, ctx: InsightContext): string[]
```
Seeded generator (mulberry32) keyed by a hash of the inputs.

- [ ] Tests: constant samples `[2,2,...]` over 5 days → every percentile 10; same input twice → identical outcomes; fewer than 10 samples → error; all-zero samples → error (no endless loop); `when` with constant 2/day, 10 items, start d → d+4 (the start day counts); at(95) of `howMany` ≤ at(50), at(95) of `when` ≥ at(50); PBC: `sigma === mrMean/1.128`, a single spike gives a `large` signal, 8 above the mean give `smallSustained`; flow efficiency of a 4-day item with 1 queue day that is also blocked = 75; `insightsFor` on empty data returns no sentence containing `NaN` or `null`.
- [ ] Implement, tests pass, commit.

### Task 8: Web shell, setup flow and data table

**Files:** `web/src/{main,App,api,state}.tsx`, `setup/*.tsx`, `views/Data.tsx`, `styles.css`

**Consumes:** routes of Tasks 2–4; `derive`, `suggestMapping`, `mappingProblem`.
**Produces:** `useApp()` → `{ dataset, derived, mapping, today, controls, setControls, openItems(items, title) }`; `controls: { period: Period; filter: Filter; hiddenStages: string[]; idealWip: { min?: number; max?: number } }`; `VIEWS: { id: ViewId; title: string; subtitle: string; component }[]` with titles and subtitles from spec section 8.

- [ ] Build: first-run wizard (connect → data set with source and history → sync with progress → mapping by drag and drop → dashboard) and "Try with sample data"; connection screen with expiry warning; data-set editor; data table with the views, sorting, date format and CSV export from the features file.
- [ ] Unit test `toCsv(rows)` quotes commas, quotes and newlines, and prefixes cells starting `= + - @` with `'`.
- [ ] `npm run build` and tests pass; commit.

### Task 9: Shared controls and flow views

**Files:** `components/*.tsx`, `views/{AgingWip,WorkItemAge,Scatterplot,Throughput,Wip,Cfd}.tsx`

**Produces:** `<Chart option onItemClick onRangeChange />` (PNG export via toolbox); `<ViewFrame view filtersAndStages help empty>`; `useViewData()` merging global and per-chart filter and hidden stages.

- [ ] Implement each view with every control and insight in the features file.
- [ ] Playwright: with sample data each of these views renders a chart canvas, has no console error, and shows the empty state when the filter matches nothing. Commit.

### Task 10: Forecast and breakdown views

**Files:** `views/{CycleHistogram,ProcessBehaviour,FlowEfficiency,HeatMap,ThroughputHistogram,HowMany,When}.tsx`

- [ ] Implement as in the features file; extend the Playwright test to these views; commit.

### Task 11: Dashboard and saved views

**Files:** `views/Dashboard.tsx`, `components/SavedViews.tsx`; route `GET/POST/DELETE /api/datasets/:id/views`

- [ ] Server test: a saved view round-trips and is deleted with its data set.
- [ ] Dashboard blocks from the features file, each hideable; saved views store `controls`; extend Playwright; commit.

### Task 12: Delivery

**Files:** `start.cmd`, `README.md`

- [ ] `start.cmd` installs and builds if needed, starts the server and opens the browser.
- [ ] README: requirements, start, creating a token (classic and scoped), where data is stored, how to delete it.
- [ ] Fresh `npm ci && npm test && npm run build && npm run e2e`; walk the sample data in a browser; `git grep` finds no competitor names; commit and push.
