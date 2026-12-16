import { describe, expect, it } from 'vitest';
import { fakeFetch, jsonResponse, testApp } from './helpers.ts';

describe('saved views', () => {
  it('round-trips and is deleted with its data set', async () => {
    const { request, store } = testApp(fakeFetch(() => jsonResponse({}, 500)).fetch);
    await request('POST', '/api/demo');
    const view = { id: 'v1', name: 'Bugs', state: { controls: { filter: { type: ['Bug'] } }, page: '#/aging' } };
    expect((await request('POST', '/api/datasets/demo/views', view)).statusCode).toBe(200);
    expect((await request('GET', '/api/datasets/demo/views')).json()).toEqual([view]);
    await request('DELETE', '/api/datasets/demo');
    expect(store.listViews('demo')).toEqual([]);
  });

  it('rejects a view without a name and can delete one', async () => {
    const { request } = testApp(fakeFetch(() => jsonResponse({}, 500)).fetch);
    await request('POST', '/api/demo');
    expect((await request('POST', '/api/datasets/demo/views', { id: 'v', name: ' ', state: {} })).statusCode).toBe(400);
    await request('POST', '/api/datasets/demo/views', { id: 'v', name: 'A', state: {} });
    await request('DELETE', '/api/datasets/demo/views/v');
    expect((await request('GET', '/api/datasets/demo/views')).json()).toEqual([]);
  });
});
