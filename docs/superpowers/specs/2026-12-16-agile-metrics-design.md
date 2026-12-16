# agile-metrics: design

Date: 2026-12-16. Status: approved.

Feature specification: [features.md](../../features.md).

Choices marked **(builder's call)** were neither requested nor discussed. They change if you disagree.

## 1. Intent

A personal application that pulls work history from Jira and shows flow metrics, dashboards and insights. It must be intuitive and easy to use.

Assumed motivation, not yet confirmed: having these metrics without paying a per-user licence.

## 2. Goals and limits

**Goals**

- Connect to Jira with a personal API token, configured in the UI.
- Deliver the views and controls in the feature specification, on Jira data.
- One user, on their own Windows or macOS computer, no logins.
- From first start to first dashboard in a few guided steps, without reading documentation.
- Code in a private GitHub repository named `agile-metrics`.

**Out of scope**

- Multiple people, logins, permissions, server hosting, sharing views.
- Azure DevOps, Trello, Confluence, Jira gadgets, AI assistant.
- CSV/Excel/JSON import **(builder's call: the request is Jira)**.
- Jira Data Center. **Jira Cloud** is assumed.
- Writing to Jira. The application only reads.

**What would make this a failure**

- Numbers that cannot be trusted: every chart must let you see the items behind it.
- A setup that requires knowing the API or the internal structure of Jira.
- The token showing up in the browser, in logs or in the repository, or being sent anywhere but Jira.

## 3. Constraints

- Jira Cloud rejects direct browser calls made with a token (CORS), so there is a local server.
- API tokens expire (one year at most).
- Search uses `/rest/api/3/search/jql` with `nextPageToken`; the old endpoint was removed.
- Requests are rate limited (HTTP 429 with `Retry-After`).
- Node 24 is installed; Python is not.
- The product has its own name and visual identity.
- The interface and all documentation are in English.

## 4. Approaches considered

| Approach | For | Against |
|---|---|---|
| **A. Local web application** (chosen) | Instant charts over a local copy; the same code can serve a team version; uses the installed Node | A process runs while it is in use |
| B. Windows desktop application | Own icon and window | Heavy installer, Windows warning without a paid certificate, harder to turn into a team version |
| C. Local web with no database | Simplest | Waits for the whole history on every start; hits Jira limits |

**A** was chosen by the user.

## 5. Architecture

Node 24 and TypeScript, one repository with three packages:

| Package | Does | Depends on |
|---|---|---|
| `core` | Metric calculations as pure functions: takes items, mapping and filters, returns series and insights | nothing |
| `server` | Stores the connection, syncs with Jira, serves items and the web application | `core` (types only) |
| `web` | Screens, charts, filters | `core` |

Calculations run in the browser over items loaded in one go, so filters respond immediately. A few thousand items is the expected volume.

Libraries **(builder's call)**: Fastify for the server, SQLite through the `node:sqlite` module built into Node, React with Vite, Apache ECharts for charts, Vitest and Playwright for tests.

### Security

- The server listens on `127.0.0.1` only (port 4680, configurable) and rejects requests with a different `Host` or `Origin`, so another page open in the browser cannot use it.
- The token is encrypted for the current user: with Windows data protection (DPAPI) on Windows, and on macOS with AES-256-GCM using a random key kept in the login Keychain. As on Windows, programs run by the same user could read it. The screen shows only the last 4 characters; the token never goes back to the browser or into logs.
- The Jira address must be `https://*.atlassian.net`.
- The database and settings live in `data/`, inside the project folder, ignored by Git.

## 6. Connection and sync

### Connection

A "Jira connection" screen: address, email, API token, expiry date (optional), and a "Test connection" button that shows the authenticated user's name. It links to the token creation page with short instructions.

Both classic and scoped tokens are accepted. Scoped tokens go through `https://api.atlassian.com/ex/jira/{cloudId}`; the application detects which kind it received. The screen lists the read permissions needed.

A warning appears 14 days before the stated expiry. On a 401, the message says the token expired or was revoked and links to the connection screen. A button deletes the connection and the data.

### Data sets

There can be several, each with its own workflow mapping. Source: a **board**, a **saved filter or JQL**, or a **project**. Options:

- **History, configurable per data set:** last N months (any number), since a given date, or all history. The default is 12 months **(builder's call)**. It can be changed later, which triggers a full resync. Items that are not finished are always included.
- Item types: a selector in the data set. **Epics and sub-tasks are excluded by default** **(builder's call)**.
- Board: apply the board's sub-filter or not.
- Custom fields to include in filters.

For a limited history, the sync downloads items outside Jira's "Done" status category plus items updated within the period. It does not rely on the `resolution` field, which many workflows leave empty. After mapping, an item finished before the start of the period is left out of the metrics.

### Sync

- A "Sync" button, and a sync on open when the last one is more than 4 hours old.
- Search through `/search/jql`, history through `POST /rest/api/3/changelog/bulkfetch` (or per item if unavailable).
- Incremental by the `updated` field, with a margin. Every sync also compares the list of keys, to remove items deleted, moved or no longer matching.
- Progress bar; honours `Retry-After` and retries with growing delays.
- A failed sync leaves the previous data untouched.
- The screen always shows the date of the last sync.

## 7. Workflow stages and calculation rules

### Mapping

An ordered list of stages, each "not started", "active" or "done", with Jira statuses dragged into them. For a board it is pre-filled from the columns. An active stage can be marked as a **queue** (waiting).

A separate **"Discarded"** group holds work closed without being delivered **(builder's call)**. An item is discarded if its current status is in this group or its resolution is on the discard list (by default Won't Do, Duplicate, Cancelled, Declined, Cannot Reproduce; editable). Discarded items count in no metric; they appear in the data table.

Unmapped statuses are shown with a warning and a count. A pass through one is ignored, but an item whose **current** status is unmapped is left out of the metrics and listed, so it does not age forever as WIP.

### Dates per item

The history is read in order, counting item creation as entry into its initial status. On entering stage k, every stage up to k without a date receives that date (skipped ones included) and stages after k lose their date. Work is measured in calendar days in the computer's time zone. A delivered item that never went through an active stage counts, with cycle time 1.

**Owner of each day:** a day belongs to one stage only, the one the item is in at the end of the day. The finishing day belongs to the last stage before "done". The days per stage therefore add up to the cycle time. Because dates follow the move-back rule, time lost to a step backwards stays in the earlier stage.

**WIP on a day:** items started by that day and not finished by the end of it. "WIP today" is the current value.

### Definitions

| Metric | Rule |
|---|---|
| Start and finish | Entry into the first active stage and into the first done stage |
| Cycle time | finish − start + 1, in days |
| Work item age | today − start + 1 |
| Blocked | Intervals in which the "Flagged" field was set. A partial day counts; blocking and unblocking on the same day does not |
| Cycle time percentile p | Smallest value such that at least p% of items are equal or lower |
| Percentile p for throughput and "How Many" | Largest N such that at least p% of cases have N or more |
| Aging pace bands | Per stage, percentiles 50/70/85/95 of the age at which finished items left it; needs 10 finished items |
| Monte Carlo | 10,000 trials sampling daily throughput from the chosen period, zero days included. Excludes today (incomplete) and days before the history starts. Needs 10 days and at least one finished item; fixed seed so the same request gives the same result **(builder's call)** |
| Process Behaviour | Items ordered by completion time. Average ± 2.66 × average moving range (lower limit not below 0); range limit 3.27 ×; sigma = average moving range / 1.128. Signals: 1 point outside the limits; 2 of 3 beyond 2 sigma and 4 of 5 beyond 1 sigma, always on the same side; 8 in a row on the same side |
| Flow efficiency | (cycle time − idle days) / cycle time; idle = days between start and finish that belong to a queue stage or are blocked, each day counted once |
| Heat Map | Each cell sums the days that items with that attribute spent in the stage |
| CFD | Per day, how many items have entered each stage; table with arrival rate, throughput, average WIP and approximate cycle time (average WIP / average daily throughput) |
| Stalled | More than N days without changing stage (7 by default) |

## 8. Interface

The interface is in English.

### First start

1. Connect to Jira.
2. Choose the board (or filter, or project) and the history.
3. Confirm the pre-filled stages.
4. See the dashboard.

Alongside this there is **"Try with sample data"**, without Jira **(builder's call)**.

### Navigation

Each menu entry is the **chart name**, with the question it answers as a **subtitle**:

| Menu entry | Subtitle |
|---|---|
| Dashboard | How are we doing? |
| Aging WIP | What is at risk right now? |
| Work Item Age | Is work in progress getting older? |
| Cycle Time Scatterplot | How long does an item take? |
| Cycle Time Histogram | Which durations are most common? |
| Process Behaviour | Is the process stable? |
| Flow Efficiency | How much of the time is waiting? |
| Heat Map | Where does the time go? |
| Throughput | How much do we deliver? |
| Throughput Histogram | How much can we deliver per day? |
| WIP | How much are we working on at once? |
| Cumulative Flow Diagram | Where is work piling up? |
| Monte Carlo: How Many | How many items by a date? |
| Monte Carlo: When | When will it be ready? |
| Data | What is behind the numbers? |

Data sets and the Jira connection sit under a settings area. Each view has a "How to read this" panel and an empty state that says what is missing.

### Several boards

Added after the first release. A board is a data set.

| Approach | For | Against |
|---|---|---|
| Keep shared settings | No work | Period and target WIP carry over from one board to the next |
| **Separate each board** (chosen) | Each board is looked at in its own way; bookmarks and tabs per board | No overview of all boards |
| Also an "All boards" page | One look at every team | More work; not asked for now |
| Several Jira connections | Boards from different sites | More work; all boards are expected on one site |

- Addresses are `#/b/<board>/<page>`. An address without a board, or with a deleted one, is completed with the last board used.
- Period, filters, visible stages, target WIP and hidden dashboard blocks are stored per board in the database, and deleted with the board.
- Options of a single chart last for the session only, because some are dates that go stale; saved views keep them.

### Insights

Plain-language sentences computed by rules (no AI), next to each chart. For example:

- "85% of items finish in 12 days or less."
- "3 items in progress are already past that value."
- "WIP rose 30% over the last 30 days."

## 9. Errors

Messages say what happened and what to do: wrong credentials, expired token, no permission for the project, no network, Jira rate limit, mapping without an active or done stage, too little data for a view.

## 10. Tests

- `core`: hand-calculated cases for every rule in section 7.
- `server`: Jira client against a simulated Jira (pagination, 429, 401, history).
- `web`: one test per view with the sample data.
- Against real Jira: with the user's token, which the user types into the screen. Confirm the endpoints and the scoped token permissions there.

## 11. Build order

Each step is usable. The work is complete only with all five.

1. Foundation, connection, sync and sample data.
2. Stage mapping, calculations and data table.
3. Cycle Time Scatterplot, Aging WIP, Throughput, WIP, CFD and shared controls.
4. Monte Carlo and the remaining views.
5. Dashboard, insights, saved views and polish.

## 12. Delivery

- `npm install` and `npm start`; a `start.cmd` (Windows) or `start.command` (macOS) shortcut that starts the server and opens the browser.
- README in English with installation and token creation.
- Private repository on GitHub.

## 13. Left to the builder

Internal code structure, database schema, visual components, colours and typography, help texts.
