import type { Filter } from '@agile/core';
import { useOption } from '../state.tsx';
import type { LocalControls } from './ViewFrame.tsx';

export function useLocalControls(): LocalControls {
  const [filter, setFilter] = useOption<Filter>('filter', {});
  const [hiddenStages, setHiddenStages] = useOption<string[]>('hiddenStages', []);
  return { filter, setFilter, hiddenStages, setHiddenStages };
}
