import { blockedInCycle, cycleTime, daysPerStage, toDay, type Day, type Item, type RawItem } from '@agile/core';
import { useMemo, useState } from 'react';
import { useLocalControls } from '../components/useLocalControls.ts';
import { Icon } from '../components/Icon.tsx';
import { ViewFrame } from '../components/ViewFrame.tsx';
import { download, toCsv, type Cell } from '../csv.ts';
import { formatDay, safeUrl, type DateFormat } from '../format.ts';
import { useApp, useViewData, useOption } from '../state.tsx';
import { META } from './meta.ts';

type TableView = 'basic' | 'cycle' | 'throughput' | 'wip' | 'raw';

const TABLE_VIEWS: [TableView, string][] = [
  ['basic', 'Basic'], ['cycle', 'Cycle time'], ['throughput', 'Throughput'], ['wip', 'Work in progress'], ['raw', 'Raw source'],
];

/** A day column is sorted by number and shown in the chosen date format. */
interface Column {
  name: string;
  value: (row: Row) => Cell | null;
  date?: boolean;
}

interface Row {
  raw: RawItem;
  item: Item | null;
  state: string;
}

const list = (values: string[]) => values.join(' | ');

export function Data() {
  const local = useLocalControls();
  const { items, derived, mapping } = useViewData(local);
  const { today } = useApp();
  const [view, setView] = useOption<TableView>('view', 'basic');
  const [format, setFormat] = useState<DateFormat>((localStorage.getItem('dateFormat') as DateFormat) || 'iso');
  const [sort, setSort] = useOption<{ column: number; down: boolean }>('sort', { column: 0, down: false });
  const [highlight, setHighlight] = useState('');

  const { columns, rows } = useMemo((): { columns: Column[]; rows: Row[] } => {
    const measured: Row[] = items.map((item) => ({
      raw: item.raw,
      item,
      state: item.end !== null ? 'Done' : item.start !== null ? 'In progress' : 'Not started',
    }));
    const rest: Row[] = [
      ...derived.discarded.map((raw) => ({ raw, item: null, state: 'Discarded' })),
      ...derived.unmapped.map((raw) => ({ raw, item: null, state: 'Status not mapped' })),
    ];
    const key: Column = { name: 'Key', value: (r) => r.raw.key };
    const summary: Column = { name: 'Summary', value: (r) => r.raw.summary };
    const type: Column = { name: 'Type', value: (r) => r.raw.type };
    const day = (name: string, value: (r: Row) => Day | null): Column => ({ name, value, date: true });
    const started = day('Started', (r) => r.item?.start ?? null);
    const finished = day('Finished', (r) => r.item?.end ?? null);

    if (view === 'basic') {
      return {
        rows: [...measured, ...rest],
        columns: [
          key, summary, type,
          { name: 'State', value: (r) => r.state },
          ...mapping.stages.map((s, i) => day(s.name, (r) => r.item?.stageDates[i] ?? null)),
          { name: 'Blocked days', value: (r) => r.item?.blocked.size ?? null },
          { name: 'Blocked', value: (r) => (r.item?.blockedNow ? 'Yes' : 'No') },
          { name: 'Assignee', value: (r) => r.raw.assignee },
          { name: 'Priority', value: (r) => r.raw.priority },
          { name: 'Labels', value: (r) => list(r.raw.labels) },
        ],
      };
    }
    if (view === 'cycle') {
      const stageColumns = mapping.stages.flatMap((s, i) =>
        s.kind === 'active' ? [{ name: `Days in ${s.name}`, value: (r: Row) => daysPerStage(r.item!, today)[i] }] : [],
      );
      return {
        rows: measured.filter((r) => r.item!.end !== null),
        columns: [
          key, summary, type, started, finished,
          { name: 'Cycle time', value: (r) => cycleTime(r.item!, true) },
          { name: 'Without blocked days', value: (r) => cycleTime(r.item!, false) },
          ...stageColumns,
        ],
      };
    }
    if (view === 'throughput') {
      return {
        rows: measured.filter((r) => r.item!.end !== null),
        columns: [finished, key, summary, type, { name: 'Assignee', value: (r) => r.raw.assignee }],
      };
    }
    if (view === 'wip') {
      return {
        rows: measured.filter((r) => r.state === 'In progress'),
        columns: [
          key, summary, type, started,
          { name: 'Age', value: (r) => today - r.item!.start! + 1 },
          { name: 'Blocked days', value: (r) => blockedInCycle(r.item!, today) },
          day('Last stage change', (r) => r.item!.lastMoved),
        ],
      };
    }
    return {
      rows: [...measured, ...rest],
      columns: [
        key, summary, type,
        day('Created', (r) => toDay(r.raw.created)),
        { name: 'Status id', value: (r) => r.raw.statusId },
        { name: 'Resolution', value: (r) => r.raw.resolution },
        { name: 'Components', value: (r) => list(r.raw.components) },
        { name: 'Fix versions', value: (r) => list(r.raw.fixVersions) },
        { name: 'Status changes', value: (r) => r.raw.statusChanges.length },
        { name: 'URL', value: (r) => r.raw.url },
      ],
    };
  }, [view, items, derived, mapping, today]);

  const sorted = useMemo(() => {
    const column = columns[Math.min(sort.column, columns.length - 1)];
    const blank = (v: Cell | null) => v === null || v === '';
    return [...rows].sort((a, b) => {
      const [x, y] = [column.value(a), column.value(b)];
      // Empty cells stay at the bottom in either direction.
      if (blank(x) || blank(y)) return Number(blank(x)) - Number(blank(y));
      const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true });
      return sort.down ? -order : order;
    });
  }, [rows, columns, sort]);

  const text = (column: Column, row: Row): Cell => {
    const value = column.value(row);
    return column.date ? formatDay(value as Day | null, format) : (value ?? '');
  };
  const exportCsv = () => {
    const csv = toCsv(columns.map((c) => c.name), sorted.map((r) => columns.map((c) => text(c, r))));
    // The byte order mark makes spreadsheets read accented letters correctly.
    download(`agile-metrics-${view}.csv`, `﻿${csv}`, 'text/csv;charset=utf-8');
  };

  return (
    <ViewFrame
      title={META.data.title}
      subtitle={META.data.subtitle}
      local={local}
      help={<p>Every chart is calculated from these items. Use it to check a number. Click a column name to sort by it.</p>}
      options={
        <>
          <label>
            Table
            <select value={view} onChange={(e) => (setView(e.target.value as TableView), setSort({ column: 0, down: false }))}>
              {TABLE_VIEWS.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Dates
            <select value={format} onChange={(e) => (setFormat(e.target.value as DateFormat), localStorage.setItem('dateFormat', e.target.value))}>
              <option value="iso">2026-12-31</option>
              <option value="dmy">31/12/2026</option>
              <option value="mdy">12/31/2026</option>
            </select>
          </label>
          <button type="button" className="button" onClick={exportCsv}>
            <Icon name="download" />
            Export CSV
          </button>
        </>
      }
      empty={rows.length ? null : 'No items match this selection.'}
    >
      <p className="hint">
        {sorted.length} rows{sorted.length > 1000 && ', showing the first 1000 (the export has all of them)'}
      </p>
      <div className="table-scroll tall">
        <table className="data">
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={c.name} aria-sort={sort.column === i ? (sort.down ? 'descending' : 'ascending') : undefined}>
                  <button type="button" className="link" onClick={() => setSort({ column: i, down: sort.column === i && !sort.down })}>
                    {c.name}
                    {sort.column === i ? (sort.down ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, 1000).map((row) => (
              <tr key={row.raw.key} className={highlight === row.raw.key ? 'highlight' : ''} onClick={() => setHighlight(row.raw.key)}>
                {columns.map((c) => (
                  <td key={c.name} className={typeof c.value(row) === 'number' && !c.date ? 'number' : undefined}>
                    {c.name === 'Key' && safeUrl(row.raw.url) ? (
                      <a href={row.raw.url} target="_blank" rel="noreferrer">{row.raw.key}</a>
                    ) : (
                      text(c, row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ViewFrame>
  );
}
