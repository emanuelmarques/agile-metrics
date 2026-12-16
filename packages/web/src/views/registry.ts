import type { ComponentType } from 'react';
import { AgingWip } from './AgingWip.tsx';
import { Cfd } from './Cfd.tsx';
import { CycleHistogram } from './CycleHistogram.tsx';
import { Dashboard } from './Dashboard.tsx';
import { Data } from './Data.tsx';
import { FlowEfficiency } from './FlowEfficiency.tsx';
import { HeatMap } from './HeatMap.tsx';
import { HowMany } from './HowMany.tsx';
import { META, type ViewId } from './meta.ts';
import { People } from './People.tsx';
import { ProcessBehaviour } from './ProcessBehaviour.tsx';
import { Scatterplot } from './Scatterplot.tsx';
import { Throughput } from './Throughput.tsx';
import { ThroughputHistogram } from './ThroughputHistogram.tsx';
import { When } from './When.tsx';
import { Wip } from './Wip.tsx';
import { WorkItemAge } from './WorkItemAge.tsx';

const view = (id: ViewId, component: ComponentType) => ({ id, component, ...META[id] });

export const VIEWS = [
  view('dashboard', Dashboard),
  view('people', People),
  view('aging-wip', AgingWip),
  view('work-item-age', WorkItemAge),
  view('cycle-time-scatterplot', Scatterplot),
  view('cycle-time-histogram', CycleHistogram),
  view('process-behaviour', ProcessBehaviour),
  view('flow-efficiency', FlowEfficiency),
  view('heat-map', HeatMap),
  view('throughput', Throughput),
  view('throughput-histogram', ThroughputHistogram),
  view('wip', Wip),
  view('cfd', Cfd),
  view('how-many', HowMany),
  view('when', When),
  view('data', Data),
];

const group = (label: string | null, ids: ViewId[]) => ({ label, views: ids.map((id) => VIEWS.find((v) => v.id === id)!) });

/** The menu, by the kind of question the charts answer. */
export const GROUPS = [
  group(null, ['dashboard', 'people']),
  group('Work in progress', ['aging-wip', 'work-item-age', 'wip', 'cfd']),
  group('Time', ['cycle-time-scatterplot', 'cycle-time-histogram', 'process-behaviour', 'flow-efficiency', 'heat-map']),
  group('Delivery', ['throughput', 'throughput-histogram']),
  group('Forecast', ['how-many', 'when']),
];
