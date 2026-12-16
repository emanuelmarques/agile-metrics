# agile-metrics

Flow metrics, dashboards and Monte Carlo forecasts for Jira Cloud, running on your own computer.

You get a dashboard and these views: Aging WIP, Work Item Age, Cycle Time Scatterplot, Cycle Time
Histogram, Process Behaviour, Flow Efficiency, Heat Map, Throughput, Throughput Histogram, WIP,
Cumulative Flow Diagram, Monte Carlo (how many, and when) and the underlying data table. The full list
is in [docs/features.md](docs/features.md).

The app only reads from Jira. It never changes anything there.

## Screenshots

All of them show the built-in sample data.

**Dashboard**: what needs attention, cycle time, the forecast and where the work is today.

![Dashboard with the items that need attention, cycle time, forecast and work in progress by stage](docs/screenshots/dashboard.png)

**Aging WIP**: the age of each item in progress against the pace of finished work.

![Aging WIP chart with one column per stage and percentile bands](docs/screenshots/aging-wip.png)

**Cycle Time Scatterplot**: how long items take, with percentiles and a service level.

![Cycle time scatterplot with percentile lines and insights](docs/screenshots/cycle-time-scatterplot.png)

**Monte Carlo**: how many items are likely to be finished by a date.

![Monte Carlo forecast with four confidence levels and the distribution of trials](docs/screenshots/how-many.png)

**People**: what each person has in progress and what they finished.

![People page with one row per person](docs/screenshots/people.png)

## Requirements

- Windows 10 or 11, or macOS.
- [Node.js](https://nodejs.org) 24 or newer.
- A Jira Cloud site (`https://your-team.atlassian.net`) and an account on it.

## Start

Double-click `start.cmd` on Windows, or `start.command` on macOS. The first start installs what is
needed, then your browser opens at <http://127.0.0.1:4680>. Keep the terminal window open while you
use the app.

On macOS, if you downloaded the code as a ZIP, the first time you may need to right-click
`start.command` and choose **Open**, or allow it in **System Settings** → **Privacy & Security**. If it
says you have no permission to run it, run `chmod +x start.command` in this folder.

After updating the code, run `npm ci` once before starting.

To look around without Jira, choose **Try with sample data** on the first screen.

## Connect to Jira

1. Open [API tokens](https://id.atlassian.com/manage-profile/security/api-tokens) in your Atlassian
   account.
2. Choose one of:
   - **Create API token** (classic): the token can do what your account can do.
   - **Create API token with scopes** (recommended): allow reading only, with `read:jira-work`,
     `read:jira-user`, `read:board-scope:jira-software`, `read:board-scope.admin:jira-software` (needed
     to read a board's columns; it only reads) and `read:project:jira`.
3. In the app, enter your Jira address, your email, the token and its expiry date, then
   **Test and save**. The app warns you 14 days before the token expires.

Then:

1. **Choose what to read**: a board, a project, a saved filter or a JQL query, and how much history.
2. **Confirm the stages**: put each Jira status in a workflow stage. The app suggests a first
   arrangement. Statuses such as "Cancelled" go to *Discarded* and are left out of every metric.
3. Use **Sync** to fetch recent changes. Data older than four hours is refreshed when you open the app.

How each number is calculated is described in the
[design document](docs/superpowers/specs/2026-12-16-agile-metrics-design.md).

## People

**People** shows, for each assignee, what is in progress and what was finished in the chosen period.
Choose a name to see their items, or every chart for that person. An item counts for whoever it is
assigned to now, so these numbers are no measure of individual performance.

## Several boards

Add one data set per board in **Data sets** → **New data set from Jira**, and switch between them at
the top of the page, in the **Board** list. Each board remembers its own period, filters, visible stages, target WIP and
hidden dashboard blocks, and has its own address that you can bookmark or open in a second tab. Options
of a single chart are not remembered: use **Saved views** for those.

## Your data

| What | Where |
| --- | --- |
| Jira items, settings and saved views | the `data` folder inside this folder |
| API token | in the same folder, encrypted for your user account only |

On Windows the token is encrypted with Windows data protection. On macOS it is encrypted with a key
that the app keeps in your login Keychain, as an item called `agile-metrics`. A `data` folder copied to
another computer cannot open the token there: enter it again.

Nothing is sent anywhere except the requests to your own Jira site. The app listens on your computer
only (`127.0.0.1`) and is not reachable from the network.

The `data` folder holds item titles and names from your Jira. Treat it like any other work data.

To delete everything:

- In the app: **Jira connection** → **Delete connection and data**; or close the app and delete the
  `data` folder.
- In your Atlassian account: revoke the API token.

## Development

```sh
npm ci
npm test          # calculations and server
npm run build     # type check and build the screens
npm run e2e       # screens
```

The screen tests use the Microsoft Edge that comes with Windows. On macOS, run
`npx playwright install chromium` once. Every push is tested on both systems with GitHub Actions.

- `packages/core`: metric calculations, no dependencies.
- `packages/server`: local server, Jira synchronisation and storage.
- `packages/web`: the screens (React and ECharts).
