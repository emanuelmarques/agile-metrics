import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.ts';
import type { SecretBox } from '../src/secrets.ts';
import { openStore } from '../src/store.ts';

export const fakeSecrets: SecretBox = {
  seal: async (plain) => `sealed:${Buffer.from(plain).toString('base64')}`,
  open: async (sealed) => Buffer.from(sealed.slice(7), 'base64').toString(),
};

export type Call = { url: URL; method: string; headers: Record<string, string>; body: any };

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

export function fakeFetch(handler: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch = (async (input: any, init: any = {}) => {
    const call: Call = {
      url: new URL(String(input)),
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return handler(call);
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

export function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'agile-metrics-'));
  return { dir, store: openStore(dir) };
}

export function testApp(fetch: typeof globalThis.fetch) {
  const { dir, store } = tempStore();
  const app = buildApp({ store, secrets: fakeSecrets, fetch, port: 4680, sleep: async () => {} });
  const request = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object, headers = {}) =>
    app.inject({ method, url, payload, headers: { host: '127.0.0.1:4680', ...headers } });
  return { app, store, dir, request };
}
