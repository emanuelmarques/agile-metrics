import { Icon } from '../components/Icon.tsx';
import { mappingProblem, suggestMapping, type DataSet, type JiraStatus, type Mapping, type Stage, type StageKind } from '@agile/core';
import { useEffect, useState, type DragEvent } from 'react';
import { api, type DataSetData } from '../api.ts';
import { useApp } from '../state.tsx';

const DISCARDED = 'discarded';
const UNMAPPED = 'unmapped';
const rank: Record<StageKind, number> = { not_started: 0, active: 1, done: 2 };

export function MappingEditor({ dataSet, onSaved }: { dataSet: DataSet; onSaved: () => void }) {
  const { reload } = useApp();
  const [data, setData] = useState<DataSetData | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [error, setError] = useState('');

  // A sync can bring new statuses, but it must not undo changes that are not saved yet.
  useEffect(() => {
    api.items(dataSet.id).then(
      (d) => {
        setData(d);
        setMapping((current) => current ?? dataSet.mapping ?? suggestMapping(d.statuses, d.items, d.boardColumns));
      },
      (e: Error) => setError(e.message),
    );
  }, [dataSet.id, dataSet.lastSync]);

  if (!data || !mapping) return <p className="empty">{error || 'Loading statuses…'}</p>;

  const counts = new Map<string, number>();
  for (const item of data.items) counts.set(item.statusId, (counts.get(item.statusId) ?? 0) + 1);
  const assigned = new Set([...mapping.stages.flatMap((s) => s.statusIds), ...mapping.discardedStatusIds]);
  const unmapped = data.statuses.filter((s) => !assigned.has(s.id));
  const byId = new Map(data.statuses.map((s) => [s.id, s]));

  const move = (statusId: string, target: string) => {
    const without = (ids: string[]) => ids.filter((id) => id !== statusId);
    setMapping({
      ...mapping,
      stages: mapping.stages.map((s) => ({ ...s, statusIds: s.id === target ? [...without(s.statusIds), statusId] : without(s.statusIds) })),
      discardedStatusIds: target === DISCARDED ? [...without(mapping.discardedStatusIds), statusId] : without(mapping.discardedStatusIds),
    });
  };
  const edit = (id: string, change: Partial<Stage>) =>
    setMapping({ ...mapping, stages: mapping.stages.map((s) => (s.id === id ? { ...s, ...change } : s)) });
  const shift = (index: number, by: number) => {
    const stages = [...mapping.stages];
    const [stage] = stages.splice(index, 1);
    stages.splice(index + by, 0, stage);
    setMapping({ ...mapping, stages });
  };
  const add = () => {
    const stage: Stage = { id: `stage-${Date.now()}`, name: 'New stage', kind: 'active', queue: false, statusIds: [] };
    const at = mapping.stages.findIndex((s) => rank[s.kind] > rank.active);
    const stages = [...mapping.stages];
    stages.splice(at < 0 ? stages.length : at, 0, stage);
    setMapping({ ...mapping, stages });
  };

  const chip = (status: JiraStatus, current: string) => (
    <li key={status.id} className="status" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', status.id)}>
      <span>{status.name}</span>
      <small title="Items now in this status">{counts.get(status.id) ?? 0}</small>
      <select aria-label={`Move ${status.name} to`} value={current} onChange={(e) => move(status.id, e.target.value)}>
        {mapping.stages.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
        <option value={DISCARDED}>Discarded</option>
        <option value={UNMAPPED}>Not mapped</option>
      </select>
    </li>
  );
  const drop = (target: string) => ({
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      if (byId.has(id)) move(id, target);
    },
  });

  const problem = mappingProblem(mapping);
  const save = async () => {
    try {
      await api.updateDataSet(dataSet.id, { mapping });
      await reload(dataSet.id);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="view">
      <header>
        <h1>Workflow stages</h1>
        <p className="subtitle">Put each Jira status in a stage, from left to right. Cycle time runs from the first active stage to the done stage.</p>
      </header>
      <div className="stages">
        {mapping.stages.map((stage, index) => (
          <div key={stage.id} className="stage" {...drop(stage.id)}>
            <input aria-label="Stage name" value={stage.name} onChange={(e) => edit(stage.id, { name: e.target.value })} />
            <select aria-label={`Kind of ${stage.name}`} value={stage.kind} onChange={(e) => edit(stage.id, { kind: e.target.value as StageKind, queue: false })}>
              <option value="not_started">Not started</option>
              <option value="active">Active</option>
              <option value="done">Done</option>
            </select>
            {stage.kind === 'active' && (
              <label className="row small">
                <input type="checkbox" checked={stage.queue} onChange={(e) => edit(stage.id, { queue: e.target.checked })} />
                Waiting queue
              </label>
            )}
            <ul>{stage.statusIds.flatMap((id) => byId.get(id) ?? []).map((s) => chip(s, stage.id))}</ul>
            <div className="row">
              <button type="button" className="link" disabled={index === 0} onClick={() => shift(index, -1)} aria-label={`Move ${stage.name} left`}><Icon name="left" /></button>
              <button type="button" className="link" disabled={index === mapping.stages.length - 1} onClick={() => shift(index, 1)} aria-label={`Move ${stage.name} right`}><Icon name="right" /></button>
              <span className="spacer" />
              <button type="button" className="link danger" onClick={() => setMapping({ ...mapping, stages: mapping.stages.filter((s) => s.id !== stage.id) })}>
                <Icon name="trash" size={14} /> Remove
              </button>
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="button" onClick={add}><Icon name="plus" />Add stage</button>

      <div className="buckets">
        <div className="stage" {...drop(DISCARDED)}>
          <h3>Discarded</h3>
          <p className="hint">Closed without being delivered. Counted in no metric.</p>
          <ul>{mapping.discardedStatusIds.flatMap((id) => byId.get(id) ?? []).map((s) => chip(s, DISCARDED))}</ul>
          <label>
            Also discard these resolutions (comma separated)
            <input
              defaultValue={mapping.discardedResolutions.join(', ')}
              onBlur={(e) => setMapping({ ...mapping, discardedResolutions: e.target.value.split(',').map((r) => r.trim()).filter(Boolean) })}
            />
          </label>
        </div>
        <div className="stage" {...drop(UNMAPPED)}>
          <h3>Not mapped</h3>
          <p className="hint">Items currently in these statuses are left out of the metrics.</p>
          <ul>{unmapped.map((s) => chip(s, UNMAPPED))}</ul>
        </div>
      </div>

      {unmapped.length > 0 && (
        <p className="warning">{unmapped.reduce((n, s) => n + (counts.get(s.id) ?? 0), 0)} items are in statuses that are not mapped.</p>
      )}
      {problem && <p className="error">{problem}</p>}
      {error && <p className="error">{error}</p>}
      <button type="button" className="button primary" disabled={!!problem} onClick={save}><Icon name="check" />Save stages</button>
    </section>
  );
}
