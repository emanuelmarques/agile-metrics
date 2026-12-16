import { daysPerStage, fieldValues, heatMap, type Item } from '@agile/core';
import { useState } from 'react';
import { Chart } from '../components/Chart.tsx';
import { useFields } from '../components/Filters.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { escapeHtml } from '../format.ts';
import { useApp, useViewData } from '../state.tsx';
import { SelectField } from './common.tsx';
import { META } from './meta.ts';

// Light ramps, so the dark number inside each cell stays readable in both themes.
const PALETTES = {
  'blue-red': { name: 'Blue, white, red', colours: ['#8fbdf2', '#ffffff', '#f59a9a'] },
  'green-red': { name: 'Green, yellow, red', colours: ['#8fd19e', '#fbe08a', '#f59a9a'] },
  'green-purple': { name: 'Green, white, purple', colours: ['#8fd19e', '#ffffff', '#c0a9ee'] },
  'purple-orange': { name: 'Purple, white, orange', colours: ['#c0a9ee', '#ffffff', '#f7b27a'] },
};
type Palette = keyof typeof PALETTES;

export function HeatMap() {
  const local = useLocalControls();
  const { items, range, mapping } = useViewData(local);
  const { openItems, today } = useApp();
  const fields = useFields();
  const [field, setField] = useState('type');
  const [palette, setPalette] = useState<Palette>('blue-red');
  const meta = META['heat-map'];

  // Work finished inside the period, plus everything still in progress.
  const inPeriod = items.filter((i) => i.start !== null && (i.end === null || (i.end >= range.from && i.end <= range.to)));
  const map = heatMap(inPeriod, mapping.stages.length, field, today);
  const columns = mapping.stages.map((stage, index) => ({ stage, index })).filter((c) => c.stage.kind === 'active');

  const cells = map.rows.flatMap((row, y) =>
    columns.map(({ index }, x) => {
      const days = map.days[y][index];
      const passed: Item[] = days ? map.items[y][index] : inPeriod.filter((i) => i.stageDates[index] !== null && fieldValues(i.raw, field).includes(row));
      return { value: [x, y, days], text: days ? String(days) : passed.length ? '<1' : '', items: passed, row, stage: index };
    }),
  );
  const max = Math.max(1, ...cells.map((c) => c.value[2]));

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      empty={map.rows.length ? null : 'No started item matches this selection.'}
      help={<p>Total days that items spent in each stage, split by the attribute you choose. The strongest cells are where the time goes. "&lt;1" means items passed through in less than a day. Click a cell to see its items.</p>}
      options={
        <>
          <SelectField label="Rows" value={field} onChange={setField} options={fields.map((f): [string, string] => [f.id, f.name])} />
          <SelectField label="Colours" value={palette} onChange={setPalette} options={Object.entries(PALETTES).map(([id, p]): [Palette, string] => [id as Palette, p.name])} />
        </>
      }
    >
      <Chart
        name="heat-map"
        height={Math.max(260, map.rows.length * 34 + 130)}
        onItemClick={(p) => {
          const cell = cells[p.dataIndex];
          if (!cell) return;
          openItems(
            `${cell.row} in ${mapping.stages[cell.stage].name}`,
            cell.items.map((item) => ({ item, note: `${daysPerStage(item, today)[cell.stage]} day(s) here` })),
          );
        }}
        option={(theme) => ({
          grid: { left: 140, right: 24, top: 56, bottom: 56 },
          xAxis: { type: 'category', position: 'top', data: columns.map((c) => c.stage.name), splitLine: { show: false } },
          yAxis: { type: 'category', inverse: true, data: map.rows, axisLabel: { width: 120, overflow: 'truncate' } },
          visualMap: {
            min: 0,
            max,
            orient: 'horizontal',
            left: 'center',
            bottom: 4,
            text: ['More days', 'Fewer'],
            textStyle: { color: theme.muted },
            inRange: { color: PALETTES[palette].colours },
          },
          tooltip: {
            formatter: (p: any) => {
              const cell = cells[p.dataIndex];
              return `${escapeHtml(cell.row)}, ${escapeHtml(mapping.stages[cell.stage].name)}: ${cell.text || 0} day(s), ${cell.items.length} item(s)`;
            },
          },
          series: [
            {
              type: 'heatmap',
              data: cells.map((c) => c.value),
              itemStyle: { borderColor: theme.surface, borderWidth: 2 },
              label: { show: true, color: '#191919', formatter: (p: any) => cells[p.dataIndex].text },
            },
          ],
        })}
      />
    </ViewFrame>
  );
}
