# agile-metrics

Flow metrics, dashboards and Monte Carlo forecasts for Jira Cloud, running on your own computer.

You get a dashboard and these views: Aging WIP, Work Item Age, Cycle Time Scatterplot, Cycle Time
Histogram, Process Behaviour, Flow Efficiency, Heat Map, Throughput, Throughput Histogram, WIP,
Cumulative Flow Diagram, Monte Carlo (how many, and when) and the underlying data table. The full list
is in [docs/features.md](docs/features.md).

The app only reads from Jira. It never changes anything there.

## Requirements

- Windows 10 or 11 (the token is protected with Windows encryption).
- [Node.js](https://nodejs.org) 24 or newer.
- A Jira Cloud site (`https://your-team.atlassian.net`) and an account on it.

## Start

Double-click `start.cmd`. The first start installs what is needed, then your browser opens at
<http://127.0.0.1:4680>. Keep the black window open while you use the app.

After updating the code, run `npm ci` once before starting.

To look around without Jira, choose **Try with sample data** on the first screen.

## Connect to Jira

1. Open [API tokens](https://id.atlassian.com/manage-profile/security/api-tokens) in your Atlassian
   account.
2. Choose one of:
   - **Create API token** (classic): the token can do what your account can do.
   - **Create API token with scopes** (recommended): allow reading only, with `read:jira-work`,
     `read:jira-user`, `read:board-scope:jira-software` and `read:project:jira`.
3. In the app, enter your Jira address, your email, the token and its expiry date, then
   **Test and save**. The app warns you 14 days before the token expires.

Then:

1. **Choose what to read**: a board, a project, a saved filter or a JQL query, and how much history.
2. **Confirm the stages**: put each Jira status in a workflow stage. The app suggests a first
   arrangement. Statuses such as "Cancelled" go to *Discarded* and are left out of every metric.
3. Use **Sync** to fetch recent changes. Data older than four hours is refreshed when you open the app.

How each number is calculated is described in the
[design document](docs/superpowers/specs/2026-12-16-agile-metrics-design.md).

## Your data

| What | Where |
| --- | --- |
| Jira items, settings and saved views | the `data` folder inside this folder |
| API token | in the same folder, encrypted for your Windows account only |

Nothing is sent anywhere except the requests to your own Jira site. The app listens on your computer
only (`127.0.0.1`) and is not reachable from the network.

The `data` folder holds item titles and names from your Jira. Treat it like any other work data.

To delete everything:

- In the app: **Jira connection** → **Delete connection and data**; or close the app and delete the
  `data` folder.
- In your Atlassian account: revoke the API token.

## Development

```powershell
npm ci
npm test          # calculations and server
npm run build     # type check and build the screens
npm run e2e       # screens, in the Microsoft Edge that comes with Windows
```

- `packages/core`: metric calculations, no dependencies.
- `packages/server`: local server, Jira synchronisation and storage.
- `packages/web`: the screens (React and ECharts).
