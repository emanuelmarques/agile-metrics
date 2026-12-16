import { agingInsights, agingWip, cycleTimes, PACE_PERCENTILES, paceBands, percentileAtMost, type AgingPoint } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData, useOption } from '../state.tsx';
import { ColorBy, colourGroups, dayTitle, itemsTooltip, NumberField, percentileLines, SelectField, Toggle } from './common.tsx';
import { META } from './meta.ts';

type Marker = 'diamond' | 'triangle' | 'rect';

export function AgingWip() {
  const local = useLocalControls();
  const { items, range, mapping } = useViewData(local);
  const { openItems, today } = useApp();
  const [replay, setReplay] = useOption<number | null>('replay', null);
  const [stalledAfter, setStalledAfter] = useOption<number | ''>('stalledAfter', 7);
  const [marker, setMarker] = useOption<Marker>('marker', 'diamond');
  const [highlightStalled, setHighlight] = useOption('highlightStalled', true);
  const [showBands, setBands] = useOption('showBands', true);
  const [cursor, setCursor] = useOption('cursor', false);
  const [colorBy, setColorBy] = useOption('colorBy', '');

  const asOf = Math.min(replay ?? today, today);
  const columns = mapping.stages.map((stage, index) => ({ stage, index })).filter((c) => c.stage.kind === 'active');
  const points = agingWip(items, asOf);
  const done = cycleTimes(items, range, true).map((p) => p.days);
  const p85 = percentileAtMost(done, 85);
  const bands = paceBands(items, mapping.stages.length);
  const threshold = Number(stalledAfter) || 7;
  const stalled = (p: AgingPoint) => highlightStalled && asOf - p.item.lastMoved > threshold;

  return (
    <ViewFrame
      title={META['aging-wip'].title}
      subtitle={META['aging-wip'].subtitle}
      local={local}
      insights={agingInsights(points, { p85, stalledAfter: threshold, today: asOf })}
      empty={items.length ? null : 'No items match this selection.'}
      help={
        <p>
          Each dot is an item in progress: the stage it is in and how many days old it is. The dashed lines show how long finished items took. The
          coloured bands show how old items usually were when they left each stage: green is on pace, red is slower than 85% of past work.
        </p>
      }
      options={
        <>
          <NumberField label="Stalled after (days)" min={1} value={stalledAfter} onChange={setStalledAfter} />
          <Toggle label="Mark stalled items" checked={highlightStalled} onChange={setHighlight} />
          <SelectField label="Marker" value={marker} onChange={setMarker} options={[['diamond', 'Diamond'], ['triangle', 'Triangle'], ['rect', 'Square']]} />
          <Toggle label="Pace bands" checked={showBands} onChange={setBands} />
          <Toggle label="Cursor" checked={cursor} onChange={setCursor} />
          <ColorBy value={colorBy} onChange={setColorBy} />
          <label>
            Replay
            <input type="range" min={range.from} max={today} value={asOf} onChange={(e) => setReplay(Number(e.target.value))} />
            {asOf === today ? 'today' : dayTitle(asOf)}
          </label>
        </>
      }
    >
      {!bands && showBands && <p className="hint">Pace bands appear once ten items have been finished.</p>}
      <Chart
        name="aging-wip"
        height={480}
        onItemClick={(p) => p.data?.items && openItems('Items in progress', p.data.items)}
        option={(theme) => {
          const palette = colourGroups(points.map((p) => p.item), colorBy, theme);
          const series = palette.groups.map((group) => {
            const spots = new Map<string, AgingPoint[]>();
            for (const point of points.filter((p) => palette.of(p.item) === group)) {
              const key = `${point.stage}:${point.age}:${stalled(point)}`;
              spots.set(key, [...(spots.get(key) ?? []), point]);
            }
            return {
              type: 'scatter',
              name: group,
              color: palette.colour(group),
              label: { show: true, position: 'right', color: theme.muted, fontSize: 10, formatter: (p: any) => (p.data.items.length > 1 ? p.data.items.length : '') },
              data: [...spots.values()].map((spot) => {
                const column = columns.findIndex((c) => c.index === spot[0].stage);
                // Spread dots a little so neighbouring ages do not sit on top of each other.
                const offset = ((spot[0].age % 5) - 2) * 0.07;
                return {
                  value: [column + offset, spot[0].age],
                  items: spot.map((p) => p.item),
                  symbol: stalled(spot[0]) ? marker : 'circle',
                  symbolSize: stalled(spot[0]) ? 13 : 9,
                  itemStyle: { borderColor: stalled(spot[0]) ? theme.text : theme.surface, borderWidth: stalled(spot[0]) ? 2 : 1 },
                };
              }),
            };
          });
          const bandColours = [theme.good, theme.warning, theme.serious, theme.critical, theme.critical];
          const top = Math.max(1, ...points.map((p) => p.age), ...done, p85 ?? 0);
          const areas = !showBands || !bands ? [] : columns.flatMap((c, x) => {
            const limits = bands[c.index];
            if (!limits.length) return [];
            const edges = [0, ...limits, Math.max(top, limits[limits.length - 1]) + 1];
            return edges.slice(0, -1).map((from, band) => [
              { xAxis: x - 0.45, yAxis: from, itemStyle: { color: bandColours[band], opacity: [0.18, 0.22, 0.22, 0.14, 0.07][band] } },
              { xAxis: x + 0.45, yAxis: edges[band + 1] },
            ]);
          });
          const lines = [50, 85, 95].flatMap((p) => {
            const value = percentileAtMost(done, p);
            return value === null ? [] : [{ value, label: `${p}%: ${value}`, color: theme.muted }];
          });
          return {
            grid: { left: 56, right: 70, top: 40, bottom: 40 },
            legend: colorBy ? { top: 4, left: 8 } : undefined,
            xAxis: {
              type: 'value',
              min: -0.5,
              max: Math.max(0.5, columns.length - 0.5),
              interval: 0.5,
              splitLine: { show: false },
              axisLabel: { formatter: (x: number) => (Number.isInteger(x) ? (columns[x]?.stage.name ?? '') : '') },
            },
            yAxis: { type: 'value', name: 'Age (days)', minInterval: 1, axisLine: { onZero: false }, axisPointer: { show: cursor, snap: false } },
            tooltip: { formatter: (p: any) => (p.data?.items ? itemsTooltip(`${p.data.value[1]} day(s) old`, p.data.items) : '') },
            series: [
              ...series,
              { type: 'line', silent: true, data: [], markLine: percentileLines(lines), markArea: { silent: true, data: areas } },
            ],
          };
        }}
      />
      {showBands && bands && <p className="hint">Bands, from the bottom: up to {PACE_PERCENTILES.join('%, ')}% of finished items, then beyond.</p>}
    </ViewFrame>
  );
}
