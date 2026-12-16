import type { Filter } from '@agile/core';
import { useState } from 'react';
import type { LocalControls } from './ViewFrame.tsx';

export function useLocalControls(): LocalControls {
  const [filter, setFilter] = useState<Filter>({});
  const [hiddenStages, setHiddenStages] = useState<string[]>([]);
  return { filter, setFilter, hiddenStages, setHiddenStages };
}
