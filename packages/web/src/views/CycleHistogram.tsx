import { cycleTimeInsights, cycleTimes, histogram, percentileAtMost } from '@agile/core';
import { useState } from 'react';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData } from '../state.tsx';
import { Toggle } from './common.tsx';
import { distribution, percentages } from './distribution.ts';
import { META } from './meta.ts';

export function CycleHistogram() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { openItems } = useApp();
  const [includeBlocked, setIncludeBlocked] = useState(true);
  const meta = META['cycle-time-histogram'];

  const points = cycleTimes(items, range, includeBlocked);
  const days = points.map((p) => p.days);
  const bars = histogram(days);
  const labels = bars.map((b) => String(b.value));
  let running = 0;
  const cumulative = bars.map((b) => Math.round(((running += b.count) / days.length) * 100));
  const lines = [50, 70, 85, 95].flatMap((p) => {
    const value = percentileAtMost(days, p);
    return value === null ? [] : [{ index: value - bars[0].value, label: `${p}%: ${value}` }];
  });

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      insights={cycleTimeInsights(points)}
      empty={points.length ? null : 'No item finished in this period with these filters.'}
      help={<p>How many finished items took 1 day, 2 days and so on. A long tail to the right means some items take far longer than usual. Click a bar to see its items.</p>}
      options={<Toggle label="Include blocked time" checked={includeBlocked} onChange={setIncludeBlocked} />}
    >
      <Chart
        name="cycle-time-histogram"
        onItemClick={(p) => {
          const bar = bars[p.dataIndex];
          if (bar) openItems(`Cycle time of ${bar.value} day(s)`, points.filter((point) => point.days === bar.value).map((point) => point.item));
        }}
        option={(theme) => distribution({ labels, counts: bars.map((b) => b.count), lines, xName: 'Cycle time (days)', yName: 'Items' }, theme)}
      />
      <Chart name="cycle-time-cumulative" height={220} option={(theme) => percentages(labels, cumulative, 'Finished within (%)', theme)} />
    </ViewFrame>
  );
}
