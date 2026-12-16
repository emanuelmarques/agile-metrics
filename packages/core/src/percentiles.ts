const rankOf = (p: number, n: number) => Math.min(n, Math.max(1, Math.ceil((p * n) / 100))) - 1;

/** Smallest value such that at least p% of the values are equal or lower. */
export function percentileAtMost(values: number[], p: number): number | null {
  if (!values.length) return null;
  return [...values].sort((a, b) => a - b)[rankOf(p, values.length)];
}

/** Largest N such that at least p% of the values are N or more. */
export function percentileAtLeast(values: number[], p: number): number | null {
  if (!values.length) return null;
  return [...values].sort((a, b) => b - a)[rankOf(p, values.length)];
}

export const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** The "at least N" levels worth showing: "0 or more" is true of any set, so it is left out. */
export function atLeastMarks(values: number[], percents: number[]): { percent: number; value: number }[] {
  return percents.flatMap((percent) => {
    const value = percentileAtLeast(values, percent);
    return value ? [{ percent, value }] : [];
  });
}
