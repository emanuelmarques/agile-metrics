import { describe, expect, it } from 'vitest';
import { fakeFetch, jsonResponse, testApp } from './helpers.ts';

async function twoBoards() {
  const app = testApp(fakeFetch(() => jsonResponse({}, 500)).fetch);
  await app.request('POST', '/api/demo');
  const second = (await app.request('POST', '/api/datasets', { name: 'Second', source: { kind: 'jql', jql: 'project = X' } })).json().id as string;
  return { ...app, second };
}

const settings = { controls: { period: { kind: 'last30' }, idealWip: { max: 4 } }, dashboardHidden: ['Next 30 days'] };

describe('board settings', () => {
  it('are kept for each board on its own', async () => {
    const { request, second } = await twoBoards();
    expect((await request('GET', '/api/datasets/demo/settings')).json()).toEqual({});
    expect((await request('PUT', '/api/datasets/demo/settings', settings)).statusCode).toBe(200);
    expect((await request('GET', '/api/datasets/demo/settings')).json()).toEqual(settings);
    expect((await request('GET', `/api/datasets/${second}/settings`)).json()).toEqual({});
  });

  it('are deleted with their board, and with the connection', async () => {
    const { request, store, second } = await twoBoards();
    await request('PUT', '/api/datasets/demo/settings', settings);
    await request('PUT', `/api/datasets/${second}/settings`, settings);
    await request('DELETE', '/api/datasets/demo');
    expect(store.getSettings('demo')).toBeNull();
    expect(store.getSettings(second)).toEqual(settings);
    await request('DELETE', '/api/connection');
    expect(store.getSettings(second)).toBeNull();
  });

  it('need a board that exists and an object to keep', async () => {
    const { request } = await twoBoards();
    expect((await request('PUT', '/api/datasets/nope/settings', settings)).statusCode).toBe(404);
    expect((await request('PUT', '/api/datasets/demo/settings', [1, 2])).statusCode).toBe(400);
  });
});
