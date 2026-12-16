import type { Mapping, Stage, StageKind } from './types.ts';

const rank: Record<StageKind, number> = { not_started: 0, active: 1, done: 2 };

export function mappingProblem(mapping: Mapping): string | null {
  const { stages } = mapping;
  if (!stages.some((s) => s.kind === 'active')) return 'Add at least one active stage.';
  if (!stages.some((s) => s.kind === 'done')) return 'Add a done stage.';
  if (stages.some((s, i) => i > 0 && rank[s.kind] < rank[stages[i - 1].kind])) {
    return 'Put the stages in order: not started, then active, then done.';
  }
  return null;
}

/**
 * Hiding a stage merges its statuses into the stage above. With nothing above, the stage stops counting
 * (the start moves later); hiding the final stage makes the previous one the finish line.
 */
export function withHiddenStages(mapping: Mapping, hidden: string[]): Mapping {
  if (!mapping.stages.some((s) => hidden.includes(s.id))) return mapping;
  const stages: Stage[] = [];
  for (const stage of mapping.stages) {
    const above = stages[stages.length - 1];
    if (!hidden.includes(stage.id)) stages.push({ ...stage, statusIds: [...stage.statusIds] });
    else if (above) above.statusIds.push(...stage.statusIds);
    else stages.push({ ...stage, kind: 'not_started', queue: false, statusIds: [...stage.statusIds] });
  }
  const last = stages[stages.length - 1];
  if (last && !stages.some((s) => s.kind === 'done')) Object.assign(last, { kind: 'done', queue: false });
  return { ...mapping, stages };
}
