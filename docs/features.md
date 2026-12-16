# agile-metrics: feature specification

What the application must offer. Calculation rules are in the [design document](superpowers/specs/2026-12-16-agile-metrics-design.md).

## Controls shared by all charts

- Visible period: fixed dates, last 30 days, this month, previous month, this year, all time.
- Filter by any item field, for all charts or for one chart only.
- Visible workflow stages, globally or per chart.
- Target WIP (minimum, maximum).
- Select a range directly on a chart; percentiles and statistics recalculate.
- Click a point or bar to see the items, with a link to Jira.
- Saved views (filters, period and options).
- Export any chart as PNG and the data table as CSV.

## Several boards
- One data set per board, each with its own history, workflow stages, item types and saved views.
- Period, filters, visible stages, target WIP and hidden dashboard blocks are remembered for each board.
- Every board has its own address, so it can be bookmarked, and two tabs can show two boards.

## Screens
- Menu grouped by question: work in progress, time, delivery and forecast; it folds away on a phone.
- Light, dark or automatic theme, remembered in the browser.
- When filters leave nothing to show, one button clears them.

## Views

### Dashboard
- Cycle time percentiles of finished items.
- Forecast of items for the next 30 days at four confidence levels.
- A one-line summary of what needs attention.
- WIP today against the target, with the count and oldest age in each stage; a stage opens its items.
- Pace: monthly started against finished, cumulative.
- Work item age: daily total age, average age and WIP.
- "Needs attention" list: items past the 85th percentile, stalled or blocked.
- Each block can be hidden.

### People
- One row per assignee, listed by name: items in progress, age of the oldest, items finished in the
  period and their 85th percentile cycle time.
- A page per person, with an address of its own: items in progress and why they need attention, items
  finished, and a button that shows every chart for that person.
- An item counts for the person it is assigned to now.

### Aging WIP
- Items in progress by stage and age.
- Percentile lines from finished items and per-stage pace bands.
- Stalled alert with a configurable number of days and marker.
- Replay slider to see any past day.
- Dot colour by any attribute; cursor showing the age at the mouse position.
- Insights: age summary, pacing, blocked and stalled.

### Work Item Age
- Average and total age of work in progress per day, each line can be toggled.
- Insights: current snapshot with the oldest item; trend of the recent average against the earlier one.

### Cycle Time Scatterplot
- Completion date against cycle time; points shared by several items show a count.
- Percentile lines, up to two custom ones (1–99), one highlightable as the service level expectation.
- Trend line (average, 50, 70, 85 or 95) with adjustable interval.
- Dot colour by any attribute; include or exclude blocked time; unit in days, weeks or months.
- Insights: percentile summary; fastest and slowest item types and their trend over 30 days (needs at least 60 days and 10 items per window); blocked time impact.

### Cycle Time Histogram
- Frequency per number of days, with percentile lines and a cumulative percentage line.
- Include or exclude blocked time.

### Process Behaviour
- Individuals chart and moving range chart with natural process limits and signals.
- Optional separate baseline period.

### Flow Efficiency
- Distribution of flow efficiency with the overall average and drill-down.
- Options: count blocked days as idle, choose queue stages, include items at 0%, include items with a cycle time of 1 or less.

### Heat Map
- Total days per attribute value and stage; values under one day shown as "<1".
- Four colour palettes; drill-down to items and their time per stage.

### Throughput
- Finished items per day, week or month.
- Moving average, 10 days by default, adjustable.
- Insights: delivery volume, delivery patterns, work mix by item type.

### Throughput Histogram
- Number of days per daily throughput value.
- Percentile lines meaning "at least N per day" and a cumulative percentage line.

### WIP
- Daily WIP with target lines or band and a moving average.
- Insights: median, share of days above the target, range covering 70% of days, last 30 days average, stability and trend.

### Cumulative Flow Diagram
- Stacked area per stage.
- Summary table per stage and for the system: arrival rate, throughput, WIP, cycle time.
- Arrival and departure rate lines, smoothing toggle, legend toggle.

### Monte Carlo: How Many
- Start date, end date, throughput scale factor, run more trials, choice of the history period.
- Histogram of outcomes with 50, 70, 85 and 95% confidence.

### Monte Carlo: When
- Start date, number of items or a range, throughput scale factor, run more trials, choice of the history period.
- Calendar view with the 50, 70, 85 and 95% dates, and a histogram of outcomes.

### Data
- Item table with sorting, row highlight and row count.
- Table views: basic, cycle time, throughput, work in progress, raw source.
- Configurable date format and CSV export of the current view.
