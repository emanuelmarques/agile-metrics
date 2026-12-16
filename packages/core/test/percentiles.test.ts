import { describe, expect, it } from 'vitest';
import { atLeastMarks } from '../src/index.ts';

describe('atLeastMarks', () => {
  it('gives the number of items reached on each share of days', () => {
    expect(atLeastMarks([3, 3, 2, 1], [50, 100])).toEqual([
      { percent: 50, value: 3 },
      { percent: 100, value: 1 },
    ]);
  });

  it('leaves out "0 or more", which is true of every day', () => {
    expect(atLeastMarks([2, 2, 0, 0], [50, 70, 95])).toEqual([{ percent: 50, value: 2 }]);
  });
});
