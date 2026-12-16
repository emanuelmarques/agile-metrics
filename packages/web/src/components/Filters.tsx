import { fieldValues, STANDARD_FIELDS, type Filter, type RawItem, type Stage } from '@agile/core';
import { useMemo, useState } from 'react';
import { useApp } from '../state.tsx';
import { Popover } from './Popover.tsx';

const LABELS: Record<string, string> = {
  type: 'Item type', priority: 'Priority', assignee: 'Assignee', labels: 'Labels', components: 'Components', fixVersions: 'Fix versions',
};

export function useFields(): { id: string; name: string }[] {
  const { dataSet } = useApp();
  return [
    ...STANDARD_FIELDS.map((id) => ({ id: id as string, name: LABELS[id] })),
    ...(dataSet?.customFields ?? []).map((f) => ({ id: `custom:${f.id}`, name: f.name })),
  ];
}

function FieldValues({ raws, field, chosen, onChange }: { raws: RawItem[]; field: string; chosen: string[]; onChange: (values: string[]) => void }) {
  const [search, setSearch] = useState('');
  const values = useMemo(() => [...new Set(raws.flatMap((r) => fieldValues(r, field)))].sort((a, b) => a.localeCompare(b)), [raws, field]);
  const shown = values.filter((v) => v.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="checklist">
      {values.length > 8 && <input type="search" placeholder="Search values" value={search} onChange={(e) => setSearch(e.target.value)} />}
      {shown.map((value) => (
        <label key={value}>
          <input
            type="checkbox"
            checked={chosen.includes(value)}
            onChange={(e) => onChange(e.target.checked ? [...chosen, value] : chosen.filter((v) => v !== value))}
          />
          {value}
        </label>
      ))}
    </div>
  );
}

export function FilterPicker({ label, value, onChange }: { label: string; value: Filter; onChange: (filter: Filter) => void }) {
  const { data } = useApp();
  const fields = useFields();
  const [open, setOpen] = useState('type');
  const count = Object.values(value).filter((v) => v.length).length;
  return (
    <Popover label={count ? `${label} (${count})` : label} active={count > 0} icon="filter">
      <div className="filter-fields">
        {fields.map((f) => (
          <button key={f.id} type="button" className={open === f.id ? 'chip selected' : 'chip'} onClick={() => setOpen(f.id)}>
            {f.name}
            {value[f.id]?.length ? ` · ${value[f.id].length}` : ''}
          </button>
        ))}
      </div>
      <FieldValues raws={data?.items ?? []} field={open} chosen={value[open] ?? []} onChange={(v) => onChange({ ...value, [open]: v })} />
      <button type="button" className="link" disabled={!count} onClick={() => onChange({})}>
        Clear all
      </button>
    </Popover>
  );
}

export function StagePicker({ label, stages, hidden, onChange }: { label: string; stages: Stage[]; hidden: string[]; onChange: (hidden: string[]) => void }) {
  const count = stages.filter((s) => hidden.includes(s.id)).length;
  return (
    <Popover label={count ? `${label} (${count} hidden)` : label} active={count > 0} icon="stages">
      <div className="checklist">
        {stages.map((stage) => {
          const checked = !hidden.includes(stage.id);
          // At least one active and one finishing stage have to stay.
          const activeLeft = stages.filter((s) => s.kind === 'active' && !hidden.includes(s.id)).length;
          return (
            <label key={stage.id}>
              <input
                type="checkbox"
                checked={checked}
                disabled={checked && stage.kind === 'active' && activeLeft <= 1}
                onChange={() => onChange(checked ? [...hidden, stage.id] : hidden.filter((id) => id !== stage.id))}
              />
              {stage.name}
            </label>
          );
        })}
      </div>
      <p className="hint">A hidden stage is merged into the one above it.</p>
    </Popover>
  );
}
