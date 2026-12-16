import type { ComponentType } from 'react';
import { Data } from './Data.tsx';
import { META, type ViewId } from './meta.ts';

const view = (id: ViewId, component: ComponentType) => ({ id, component, ...META[id] });

export const VIEWS = [view('data', Data)];
