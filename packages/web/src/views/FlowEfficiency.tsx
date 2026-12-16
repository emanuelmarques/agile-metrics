import { flowEfficiency } from '@agile/core';
import { Chart } from '../components/Chart.tsx';
import { useLocalControls } from '../components/useLocalControls.ts';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { useApp, useViewData, useOption } from '../state.tsx';
import { Toggle } from './common.tsx';
import { distribution } from './distribution.ts';
import { META } from './meta.ts';

const LABELS = Array.from({ length: 10 }, (_, i) => `${i * 10}–${i === 9 ? 100 : i * 10 + 9}%`);

export function FlowEfficiency() {
  const local = useLocalControls();
  const { items, range, mapping } = useViewData(local);
  const { openItems } = useApp();
  const [blockedIsIdle, setBlockedIsIdle] = useOption('blockedIsIdle', true);
  const [includeZero, setIncludeZero] = useOption('includeZero', false);
  const [includeShort, setIncludeShort] = useOption('includeShort', false);
  const [queues, setQueues] = useOption<string[] | null>('queues', null);
  const meta = META['flow-efficiency'];

  const active = mapping.stages.filter((s) => s.kind === 'active');
  const queueStageIds = queues ?? active.filter((s) => s.queue).map((s) => s.id);
  const finished = items.filter((i) => i.end !== null && i.end >= range.from && i.end <= range.to);
  const { values, average } = flowEfficiency(finished, mapping.stages, { blockedIsIdle, queueStageIds, includeZero, includeShort });
  const bucketOf = (percent: number) => Math.min(9, Math.floor(percent / 10));
  const counts = LABELS.map((_, bucket) => values.filter((v) => bucketOf(v.percent) === bucket).length);

  const nothingIdle = !blockedIsIdle && queueStageIds.length === 0;

  return (
    <ViewFrame
      title={meta.title}
      subtitle={meta.subtitle}
      local={local}
      insights={average === null ? [] : [`On average, items were being worked on ${Math.round(average)}% of their cycle time.`, `${values.length} items are measured.`]}
      empty={
        values.length
          ? null
          : nothingIdle
            ? 'Choose at least one waiting stage, or count blocked days as waiting.'
            : 'No item finished in this period with these filters.'
      }
      help={<p>The share of an item's cycle time in which it was not waiting. Waiting means sitting in a stage you mark as a queue, or being blocked. Click a bar to see its items.</p>}
      options={
        <>
          <fieldset className="row">
            <legend>Waiting stages</legend>
            {active.map((stage) => (
              <Toggle
                key={stage.id}
                label={stage.name}
                checked={queueStageIds.includes(stage.id)}
                onChange={(on) => setQueues(on ? [...queueStageIds, stage.id] : queueStageIds.filter((id) => id !== stage.id))}
              />
            ))}
          </fieldset>
          <Toggle label="Blocked days are waiting" checked={blockedIsIdle} onChange={setBlockedIsIdle} />
          <Toggle label="Include items at 0%" checked={includeZero} onChange={setIncludeZero} />
          <Toggle label="Include items done in 1 day" checked={includeShort} onChange={setIncludeShort} />
        </>
      }
    >
      <Chart
        name="flow-efficiency"
        onItemClick={(p) =>
          openItems(
            `Flow efficiency ${LABELS[p.dataIndex]}`,
            values.filter((v) => bucketOf(v.percent) === p.dataIndex).map((v) => ({ item: v.item, note: `${v.percent}%` })),
          )
        }
        option={(theme) => distribution({ labels: LABELS, counts, lines: average === null ? [] : [{ index: bucketOf(average), label: `Average ${Math.round(average)}%` }], xName: 'Flow efficiency', yName: 'Items' }, theme)}
      />
    </ViewFrame>
  );
}
