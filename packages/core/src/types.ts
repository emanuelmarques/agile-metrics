export type StageKind = 'not_started' | 'active' | 'done';

export interface Stage {
  id: string;
  name: string;
  kind: StageKind;
  queue: boolean;
  statusIds: string[];
}

export interface Mapping {
  stages: Stage[];
  discardedStatusIds: string[];
  discardedResolutions: string[];
}

export interface StatusChange {
  at: string;
  from: string;
  to: string;
}

export interface FlagChange {
  at: string;
  flagged: boolean;
}

export interface RawItem {
  id: string;
  key: string;
  summary: string;
  url: string;
  type: string;
  /** Jira hierarchy level: -1 sub-task, 0 standard, 1 and above epics and higher. */
  typeLevel: number;
  priority: string;
  labels: string[];
  components: string[];
  fixVersions: string[];
  assignee: string;
  custom: Record<string, string[]>;
  created: string;
  statusId: string;
  resolution: string;
  statusChanges: StatusChange[];
  flagChanges: FlagChange[];
}

export type Source =
  | { kind: 'board'; boardId: number; useSubFilter: boolean }
  | { kind: 'filter'; filterId: string }
  | { kind: 'jql'; jql: string }
  | { kind: 'project'; projectKey: string }
  | { kind: 'demo' };

export type History = { kind: 'months'; months: number } | { kind: 'since'; date: string } | { kind: 'all' };

export interface JiraStatus {
  id: string;
  name: string;
  category: 'new' | 'indeterminate' | 'done';
}

export interface BoardColumn {
  name: string;
  statusIds: string[];
}

export interface DataSet {
  id: string;
  name: string;
  source: Source;
  history: History;
  /** Type names to leave out; null means everything that is not a standard item (epics, sub-tasks). */
  excludedTypes: string[] | null;
  customFields: { id: string; name: string }[];
  mapping: Mapping | null;
  lastSync: string | null;
}

export const DEFAULT_DISCARDED_RESOLUTIONS = ["Won't Do", 'Duplicate', 'Cancelled', 'Declined', 'Cannot Reproduce'];
