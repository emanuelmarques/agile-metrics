import { describe, expect, it } from 'vitest';
import { boardHash, isGlobal, parseHash } from '../src/route.ts';

describe('addresses', () => {
  it('name the board and the page', () => {
    expect(boardHash('demo', 'throughput')).toBe('#/b/demo/throughput');
    expect(parseHash('#/b/demo/throughput')).toEqual({ board: 'demo', page: 'throughput' });
    expect(parseHash('#/b/demo/settings/stages')).toEqual({ board: 'demo', page: 'settings/stages' });
    expect(parseHash('#/b/demo')).toEqual({ board: 'demo', page: 'dashboard' });
  });

  it('still read the ones without a board', () => {
    expect(parseHash('')).toEqual({ board: null, page: 'dashboard' });
    expect(parseHash('#/')).toEqual({ board: null, page: 'dashboard' });
    expect(parseHash('#/wip')).toEqual({ board: null, page: 'wip' });
  });

  it('cope with a mistyped board', () => {
    expect(parseHash('#/b/%E0%A4%A/wip')).toEqual({ board: null, page: 'wip' });
  });

  it('leave the pages that belong to no board alone', () => {
    expect(isGlobal('setup')).toBe(true);
    expect(isGlobal('settings/connection')).toBe(true);
    expect(isGlobal('settings/datasets')).toBe(false);
    expect(isGlobal('dashboard')).toBe(false);
  });
});
