import { average } from './percentiles.ts';

export type SignalRule = 'large' | 'moderate' | 'moderateSustained' | 'smallSustained';

export interface ProcessBehaviour {
  mean: number;
  upper: number;
  lower: number;
  sigma: number;
  mrMean: number;
  mrUpper: number;
  /** Moving range per point; the first has none. */
  mr: (number | null)[];
  signals: { index: number; rule: SignalRule }[];
}

/** XmR chart. `values` are in order of completion; `baseline` is an inclusive index range. */
export function processBehaviour(values: number[], baseline?: [number, number]): ProcessBehaviour | null {
  const [from, to] = baseline ?? [0, values.length - 1];
  const base = values.slice(from, to + 1);
  if (base.length < 2) return null;
  const mr = values.map((v, i) => (i === 0 ? null : Math.abs(v - values[i - 1])));
  const mean = average(base)!;
  const mrMean = average(base.slice(1).map((v, i) => Math.abs(v - base[i])))!;
  const sigma = mrMean / 1.128;
  const upper = mean + 2.66 * mrMean;
  const lower = Math.max(0, mean - 2.66 * mrMean);

  const found = new Map<number, SignalRule>();
  // Rules run from strongest to weakest; a point keeps the first one it matches.
  const mark = (index: number, rule: SignalRule) => void (found.has(index) || found.set(index, rule));
  values.forEach((v, i) => (v > upper || v < lower) && mark(i, 'large'));
  const sustained = (rule: SignalRule, window: number, needed: number, beyond: number) => {
    for (let start = 0; start + window <= values.length; start++) {
      for (const side of [1, -1]) {
        const hits = [];
        for (let i = start; i < start + window; i++) if ((values[i] - mean) * side > beyond) hits.push(i);
        if (hits.length >= needed) hits.forEach((i) => mark(i, rule));
      }
    }
  };
  if (sigma > 0) {
    sustained('moderate', 3, 2, 2 * sigma);
    sustained('moderateSustained', 5, 4, sigma);
    sustained('smallSustained', 8, 8, 0);
  }
  return {
    mean, upper, lower, sigma, mrMean, mrUpper: 3.27 * mrMean, mr,
    signals: [...found].map(([index, rule]) => ({ index, rule })).sort((a, b) => a.index - b.index),
  };
}
