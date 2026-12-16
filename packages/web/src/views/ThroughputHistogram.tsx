import { atLeastMarks, histogram, throughputByDay,throughputInsights } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { dayTitle } from './common.tsx';
import { useApp, useViewData } from '../state.tsx';
import { distribution, percentages } from './distribution.ts';
import { META } from './meta.ts';

export function ThroughputHistogram() {
  const local = useLocalControls();
  const { items, range } = useViewData(local);
  const { openItems } = useApp();
  const meta = META['throughput-histogram'];

  const daily = throughputByDay(items, range.from, range.to);
  const counts = daily.map((d) => d.items.length);
  const bars = histogram(counts);
  const labels = bars.map((b) => String(b.value));
  let left = counts.length;
  const atLeast = bars.map((b) => {
    const share = Math.round((left / counts.length) * 100);
    left -= b.count;
    return share;
  });
  const lines = atLeastMarks(counts, [50, 70, 85, 95]).map(({ percent, value }) => ({ index: value - bars[0].value, label: `${percent}%: ${value}+` }));

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      insights={throughputInsights(daily)}
      empty={counts.some((c) => c > 0) ? null : 'No item finished in this period with these filters.'}
      help={<p>On how many days you finished 0 items, 1 item, 2 items and so on. A line marked "85%: 1+" means that on 85% of days at least 1 item was finished. A level has no line when not even 1 item can be promised for that share of days. Click a bar to see the items finished on those days.</p>}
    >
      <Chart
        name="throughput-histogram"
        onItemClick={(p) => {
          const bar = bars[p.dataIndex];
          if (!bar) return;
          const rows = daily.filter((d) => d.items.length === bar.value).flatMap((d) => d.items.map((item) => ({ item, note: dayTitle(d.day) })));
          openItems(`Days with ${bar.value} finished item(s)`, rows);
        }}
        option={(theme) => distribution({ labels, counts: bars.map((b) => b.count), lines, xName: 'Items finished in a day', yName: 'Days' }, theme)}
      />
      <Chart name="throughput-at-least" height={220} option={(theme) => percentages(labels, atLeast, 'Days with at least this many (%)', theme)} />
    </ViewFrame>
  );
}
