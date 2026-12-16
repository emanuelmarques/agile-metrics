import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/csv.ts';

describe('toCsv', () => {
  it('quotes commas, quotes and new lines', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'he said "no"'], ['two\nlines', 3]]))
      .toBe('a,b\r\n"x,y","he said ""no"""\r\n"two\nlines",3\r\n');
  });

  it('keeps spreadsheet formulas from running', () => {
    expect(toCsv(['t'], [['=1+1'], ['+x'], ['-x'], ['@x'], [-5]])).toBe("t\r\n'=1+1\r\n'+x\r\n'-x\r\n'@x\r\n-5\r\n");
  });
});
