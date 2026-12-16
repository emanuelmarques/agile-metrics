import type { ComponentType } from 'react';
import { AgingWip } from './AgingWip.tsx';
import { Cfd } from './Cfd.tsx';
import { Data } from './Data.tsx';
import { META, type ViewId } from './meta.ts';
import { Scatterplot } from './Scatterplot.tsx';
import { Throughput } from './Throughput.tsx';
import { Wip } from './Wip.tsx';
import { WorkItemAge } from './WorkItemAge.tsx';

const view = (id: ViewId, component: ComponentType) => ({ id, component, ...META[id] });

export const VIEWS = [
  view('aging-wip', AgingWip),
  view('work-item-age', WorkItemAge),
  view('cycle-time-scatterplot', Scatterplot),
  view('throughput', Throughput),
  view('wip', Wip),
  view('cfd', Cfd),
  view('data', Data),
];
