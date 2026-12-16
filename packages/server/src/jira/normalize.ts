import type { BoardColumn, FlagChange, JiraStatus, RawItem, StatusChange } from '@agile/core';

export interface History {
  created: string | number;
  items: Record<string, any>[];
}

export interface NormalizeContext {
  siteUrl: string;
  flaggedFieldId: string | null;
  customFields: { id: string }[];
}

const toIso = (value: string | number) => new Date(value).toISOString();

// Changelog entries have a "toString" key; reading it blindly would return Object.prototype.toString.
const own = (object: Record<string, any>, key: string) => (Object.hasOwn(object, key) ? object[key] : undefined);

function texts(value: unknown): string[] {
  if (value === null || value === undefined || value === '') return [];
  if (Array.isArray(value)) return value.flatMap(texts);
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    return texts(v.value ?? v.name ?? v.displayName ?? v.key);
  }
  return [String(value)];
}

export function normalizeItem(issue: any, histories: History[], context: NormalizeContext): RawItem {
  const fields = issue.fields;
  const created = toIso(fields.created);
  const statusChanges: StatusChange[] = [];
  const flagChanges: FlagChange[] = [];
  const ordered = [...histories].sort((a, b) => Date.parse(toIso(a.created)) - Date.parse(toIso(b.created)));
  for (const history of ordered) {
    const at = toIso(history.created);
    for (const item of history.items) {
      const field = own(item, 'fieldId') ?? own(item, 'field');
      if (field === 'status') statusChanges.push({ at, from: String(item.from), to: String(item.to) });
      else if ((context.flaggedFieldId && field === context.flaggedFieldId) || own(item, 'field') === 'Flagged') {
        flagChanges.push({ at, flagged: Boolean(own(item, 'toString') || own(item, 'to')) });
      }
    }
  }
  // Flagged when it was created: the history holds no entry for that.
  const flaggedNow = context.flaggedFieldId !== null && texts(fields[context.flaggedFieldId]).length > 0;
  if (flaggedNow && flagChanges.length === 0) flagChanges.push({ at: created, flagged: true });

  return {
    id: String(issue.id),
    key: issue.key,
    summary: fields.summary ?? '',
    url: `${context.siteUrl}/browse/${issue.key}`,
    type: fields.issuetype?.name ?? '',
    typeLevel: fields.issuetype?.hierarchyLevel ?? (fields.issuetype?.subtask ? -1 : 0),
    priority: fields.priority?.name ?? '',
    labels: fields.labels ?? [],
    components: texts(fields.components),
    fixVersions: texts(fields.fixVersions),
    assignee: fields.assignee?.displayName ?? '',
    custom: Object.fromEntries(context.customFields.map((f) => [f.id, texts(fields[f.id])])),
    created,
    statusId: String(fields.status.id),
    resolution: fields.resolution?.name ?? '',
    statusChanges,
    flagChanges,
  };
}

const category = (key: string | undefined): JiraStatus['category'] =>
  key === 'done' || key === 'indeterminate' ? key : 'new';

/** Statuses of the instance that the items use, plus any that only survive in history. */
export function usedStatuses(all: any[], items: RawItem[], names: Map<string, string>, columns: BoardColumn[] | null): JiraStatus[] {
  const used = new Set<string>(columns?.flatMap((c) => c.statusIds) ?? []);
  for (const item of items) {
    used.add(item.statusId);
    for (const change of item.statusChanges) used.add(change.from).add(change.to);
  }
  const known = new Map(all.map((s) => [String(s.id), s]));
  return [...used].map((id) => {
    const status = known.get(id);
    return status
      ? { id, name: status.name, category: category(status.statusCategory?.key) }
      : { id, name: names.get(id) ?? `Status ${id}`, category: 'indeterminate' };
  });
}
