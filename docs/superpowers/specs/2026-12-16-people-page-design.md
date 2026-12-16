# People page

## Intent

See the flow information by person: what each one is working on and what they finished.

## Approaches

1. **A People page** with one row per person, each opening a page of their own. Chosen: it shows
   everyone at a glance and keeps one person's items together.
2. A page for one person, chosen in a dropdown. Simpler, but adds little to the Assignee filter.
3. A Person dropdown in the top bar. The same filter, only closer.

## Design

- Menu entry under Dashboard. Period, filters and stages apply as on every page.
- List: person, items in progress, age of the oldest, finished in the period, 85th percentile cycle
  time. Ordered by name, items with no assignee last: the numbers are not a ranking.
- A person has an address of their own (`#/b/<board>/people/<name>`): the figures, what is in progress
  with the reasons it needs attention, what was finished, and a button that sets the Assignee filter
  and opens the dashboard, so that every chart can be seen for them.
- Jira's current assignee is the only one used; the page says so. Attributing time through the assignee
  history would need it to be read from Jira and is left out.
- "Older than 85% of finished items" compares with everyone's finished work, as the dashboard does.
