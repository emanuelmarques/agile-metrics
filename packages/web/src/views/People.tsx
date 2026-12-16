import { attention, cycleTimes, NONE, people, percentileAtMost, stageOn, type Item, type Person } from '@agile/core';
import { Icon } from '../components/Icon.tsx';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { safeUrl, shortDay } from '../format.ts';
import { useApp, useViewData } from '../state.tsx';
import { STALLED_AFTER } from './Dashboard.tsx';
import { META } from './meta.ts';

const ATTRIBUTION = 'Each item counts for the person it is assigned to now, even if others worked on it.';
const HELP = (
  <>
    <p>One row per person: what they have in progress today and what they finished in the period chosen above.</p>
    <p>{ATTRIBUTION} The numbers depend on the kind of work as much as on the person, so they are no measure of performance.</p>
  </>
);

const label = (name: string) => (name === NONE ? 'Unassigned' : name);
const days = (value: number | null) => (value === null ? '–' : `${value} d`);

/** The person named by an address such as "people/Ada%20Lovelace"; null on the list of everyone. */
function chosen(page: string): string | null {
  const encoded = page.split('/')[1];
  if (!encoded) return null;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

function Key({ item }: { item: Item }) {
  return (
    <td className="key">
      {safeUrl(item.raw.url) ? <a href={item.raw.url} target="_blank" rel="noreferrer">{item.raw.key}</a> : item.raw.key}
    </td>
  );
}

export function People() {
  const { items, range, mapping } = useViewData();
  const { page, link, today, controls, setControls } = useApp();
  const name = chosen(page);
  const rows = people(items, range, today);

  if (name === null) {
    const picked = controls.filter.assignee?.length ?? 0;
    return (
      <ViewFrame title={META.people.title} subtitle={META.people.subtitle} help={HELP} empty={rows.length ? null : 'No items match this selection.'}>
        <p className="hint">{ATTRIBUTION}</p>
        {picked > 0 && (
          <p className="row">
            <span className="hint">Showing only the people chosen in Filters.</span>
            <button type="button" className="chip" onClick={() => setControls({ filter: { ...controls.filter, assignee: [] } })}>
              Show everyone
            </button>
          </p>
        )}
        <div className="table-scroll">
          <table aria-label="People" className="people">
            <thead>
              <tr>
                <th>Person</th>
                <th className="number">In progress</th>
                <th className="number">Oldest (days)</th>
                <th className="number">Finished</th>
                <th className="number">Cycle time (85%)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((person) => (
                <tr key={person.name}>
                  <td className="key"><a href={link(`people/${encodeURIComponent(person.name)}`)}>{label(person.name)}</a></td>
                  <td className="number">{person.open.length}</td>
                  <td className="number">{person.open[0]?.age ?? '–'}</td>
                  <td className="number">{person.finished.length}</td>
                  <td className="number">{days(person.cycleTime85)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ViewFrame>
    );
  }

  // What counts as old is measured against everyone's finished work, as on the dashboard.
  const teamP85 = percentileAtMost(cycleTimes(items, range, true).map((p) => p.days), 85);
  const person: Person | undefined = rows.find((r) => r.name === name);
  const reasons = new Map(
    attention(person?.open.map((o) => o.item) ?? [], { p85: teamP85, stalledAfter: STALLED_AFTER, today }).map((a) => [a.item.raw.key, a.reasons]),
  );
  const seeEveryChart = () => {
    setControls({ filter: { ...controls.filter, assignee: [name] } });
    location.hash = link('dashboard');
  };

  return (
    <ViewFrame
      title={label(name)}
      subtitle="What is this person working on, and what did they finish?"
      help={HELP}
      empty={person ? null : `Nothing in progress or finished in this period for ${label(name)}.`}
    >
      <p className="row">
        <a className="button" href={link('people')}>
          <Icon name="left" />
          All people
        </a>
        <button type="button" className="button" onClick={seeEveryChart}>
          <Icon name="dashboard" />
          See every chart for {label(name)}
        </button>
      </p>
      {person && (
        <>
          <div className="card figures">
            {[
              { value: person.open.length, label: 'in progress' },
              { value: person.finished.length, label: 'finished in the period' },
              { value: days(person.cycleTime50), label: '50% finish within' },
              { value: days(person.cycleTime85), label: '85% finish within' },
            ].map((f) => (
              <p key={f.label} className="figure">
                <strong>{f.value}</strong>
                <span>{f.label}</span>
              </p>
            ))}
          </div>
          <p className="hint">{ATTRIBUTION}</p>
          <h2>In progress</h2>
          {person.open.length ? (
            <div className="table-scroll">
              <table aria-label="In progress">
                <thead>
                  <tr>
                    <th>Key</th><th>Summary</th><th>Stage</th><th className="number">Age (days)</th><th>Why it needs attention</th>
                  </tr>
                </thead>
                <tbody>
                  {person.open.map(({ item, age }) => (
                    <tr key={item.raw.key}>
                      <Key item={item} />
                      <td>{item.raw.summary}</td>
                      <td>{mapping.stages[stageOn(item, today) ?? -1]?.name}</td>
                      <td className="number">{age}</td>
                      <td>
                        <span className="pills">
                          {reasons.get(item.raw.key)?.map((reason) => (
                            <span key={reason} className={reason === 'Blocked' ? 'pill negative' : 'pill'}>{reason}</span>
                          ))}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="hint">Nothing in progress.</p>
          )}
          <h2>Finished in this period</h2>
          {person.finished.length ? (
            <div className="table-scroll tall">
              <table aria-label="Finished in this period">
                <thead>
                  <tr>
                    <th>Key</th><th>Summary</th><th>Type</th><th>Finished</th><th className="number">Cycle time (days)</th>
                  </tr>
                </thead>
                <tbody>
                  {[...person.finished].reverse().map((point) => (
                    <tr key={point.item.raw.key}>
                      <Key item={point.item} />
                      <td>{point.item.raw.summary}</td>
                      <td>{point.item.raw.type}</td>
                      <td>{shortDay(point.end)}</td>
                      <td className="number">{point.days}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="hint">Nothing finished in this period.</p>
          )}
        </>
      )}
    </ViewFrame>
  );
}
