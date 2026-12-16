import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { BoardColumn, DataSet, JiraStatus, RawItem } from '@agile/core';

export interface StoredConnection {
  siteUrl: string;
  email: string;
  sealedToken: string;
  tokenLast4: string;
  apiBase: string;
  expiresOn: string | null;
}

export interface Meta {
  statuses: JiraStatus[];
  boardColumns: BoardColumn[] | null;
  /** What the stored items were built from. */
  signature?: string;
}

export interface SavedView {
  id: string;
  name: string;
  state: unknown;
}

export interface Store {
  getConnection(): StoredConnection | null;
  setConnection(connection: StoredConnection): void;
  deleteAll(): void;
  listDataSets(): DataSet[];
  getDataSet(id: string): DataSet | null;
  saveDataSet(dataSet: DataSet): void;
  deleteDataSet(id: string): void;
  getItems(dataSetId: string): RawItem[];
  getMeta(dataSetId: string): Meta;
  replaceItems(dataSetId: string, items: RawItem[], meta: Meta, syncedAt: string): void;
  getSettings(dataSetId: string): unknown;
  saveSettings(dataSetId: string, settings: unknown): void;
  listViews(dataSetId: string): SavedView[];
  saveView(dataSetId: string, view: SavedView): void;
  deleteView(dataSetId: string, viewId: string): void;
  close(): void;
}

export function openStore(dir: string): Store {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'agile-metrics.db'));
  db.exec(`
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS connection (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS datasets (id TEXT PRIMARY KEY, json TEXT NOT NULL, meta TEXT);
    CREATE TABLE IF NOT EXISTS items (dataset_id TEXT NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (dataset_id, key));
    CREATE TABLE IF NOT EXISTS views (dataset_id TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (dataset_id, id));
    CREATE TABLE IF NOT EXISTS settings (dataset_id TEXT PRIMARY KEY, json TEXT NOT NULL);
  `);

  const all = <T>(sql: string, ...args: string[]) =>
    (db.prepare(sql).all(...args) as { json: string }[]).map((row) => JSON.parse(row.json) as T);
  const one = <T>(sql: string, ...args: string[]) => all<T>(sql, ...args)[0] ?? null;
  const run = (sql: string, ...args: string[]) => void db.prepare(sql).run(...args);

  const transaction = (work: () => void) => {
    db.exec('BEGIN');
    try {
      work();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };

  const saveDataSet = (dataSet: DataSet) =>
    run(
      'INSERT INTO datasets (id, json) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json',
      dataSet.id,
      JSON.stringify(dataSet),
    );

  return {
    getConnection: () => one<StoredConnection>('SELECT json FROM connection'),
    setConnection: (connection) =>
      run('INSERT INTO connection (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json', JSON.stringify(connection)),
    deleteAll: () => {
      transaction(() => db.exec('DELETE FROM connection; DELETE FROM datasets; DELETE FROM items; DELETE FROM views; DELETE FROM settings;'));
      db.exec('VACUUM');
    },
    listDataSets: () => all<DataSet>('SELECT json FROM datasets ORDER BY rowid'),
    getDataSet: (id) => one<DataSet>('SELECT json FROM datasets WHERE id = ?', id),
    saveDataSet,
    deleteDataSet: (id) =>
      transaction(() => {
        run('DELETE FROM datasets WHERE id = ?', id);
        run('DELETE FROM items WHERE dataset_id = ?', id);
        run('DELETE FROM views WHERE dataset_id = ?', id);
        run('DELETE FROM settings WHERE dataset_id = ?', id);
      }),
    getItems: (id) => all<RawItem>('SELECT json FROM items WHERE dataset_id = ?', id),
    getMeta: (id) => {
      const row = db.prepare('SELECT meta FROM datasets WHERE id = ?').get(id) as { meta: string | null } | undefined;
      return row?.meta ? (JSON.parse(row.meta) as Meta) : { statuses: [], boardColumns: null };
    },
    replaceItems: (id, items, meta, syncedAt) =>
      transaction(() => {
        const dataSet = one<DataSet>('SELECT json FROM datasets WHERE id = ?', id);
        if (!dataSet) throw new Error('The data set was deleted while it was syncing.');
        run('DELETE FROM items WHERE dataset_id = ?', id);
        const insert = db.prepare('INSERT OR REPLACE INTO items (dataset_id, key, json) VALUES (?, ?, ?)');
        for (const item of items) insert.run(id, item.key, JSON.stringify(item));
        saveDataSet({ ...dataSet, lastSync: syncedAt });
        run('UPDATE datasets SET meta = ? WHERE id = ?', JSON.stringify(meta), id);
      }),
    getSettings: (id) => one<unknown>('SELECT json FROM settings WHERE dataset_id = ?', id),
    saveSettings: (id, settings) =>
      run('INSERT INTO settings (dataset_id, json) VALUES (?, ?) ON CONFLICT(dataset_id) DO UPDATE SET json = excluded.json', id, JSON.stringify(settings)),
    listViews: (id) => all<SavedView>('SELECT json FROM views WHERE dataset_id = ? ORDER BY rowid', id),
    saveView: (id, view) =>
      run(
        'INSERT INTO views (dataset_id, id, json) VALUES (?, ?, ?) ON CONFLICT(dataset_id, id) DO UPDATE SET json = excluded.json',
        id,
        view.id,
        JSON.stringify(view),
      ),
    deleteView: (id, viewId) => run('DELETE FROM views WHERE dataset_id = ? AND id = ?', id, viewId),
    close: () => db.close(),
  };
}
