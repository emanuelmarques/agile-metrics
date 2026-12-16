import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateSiteUrl } from '../src/jira/client.ts';
import { dpapiSecretBox } from '../src/secrets.ts';
import { fakeFetch, jsonResponse, testApp } from './helpers.ts';

const input = { siteUrl: 'https://team.atlassian.net', email: 'me@example.com', token: 'SECRET-TOKEN-1234', expiresOn: null };
const okJira = () => fakeFetch(() => jsonResponse({ displayName: 'Ada' }));

describe('validateSiteUrl', () => {
  it('keeps only the origin', () => {
    expect(validateSiteUrl(' https://team.atlassian.net/jira/software ')).toBe('https://team.atlassian.net');
    expect(validateSiteUrl('team.atlassian.net')).toBe('https://team.atlassian.net');
  });

  it.each([
    'http://team.atlassian.net',
    'https://evil.com',
    'https://team.atlassian.net.evil.com',
    'https://user@team.atlassian.net',
    'https://team.atlassian.net:8443',
    'https://atlassian.net',
    '',
  ])('rejects %j', (url) => {
    expect(() => validateSiteUrl(url)).toThrow();
  });
});

describe('local server protection', () => {
  it('rejects a foreign Host header', async () => {
    const { request } = testApp(okJira().fetch);
    expect((await request('GET', '/api/connection', undefined, { host: 'evil.com' })).statusCode).toBe(403);
  });

  it('rejects a foreign Origin header', async () => {
    const { request } = testApp(okJira().fetch);
    const res = await request('DELETE', '/api/connection', undefined, { origin: 'https://evil.com' });
    expect(res.statusCode).toBe(403);
  });

  it('accepts its own origin', async () => {
    const { request } = testApp(okJira().fetch);
    const res = await request('GET', '/api/connection', undefined, { origin: 'http://127.0.0.1:4680' });
    expect(res.json()).toEqual({ configured: false });
  });
});

describe('connection', () => {
  it('tests, saves and never exposes the token', async () => {
    const jira = okJira();
    const { request, dir } = testApp(jira.fetch);
    const saved = await request('PUT', '/api/connection', input);
    expect(saved.json()).toEqual({ userName: 'Ada' });
    expect(jira.calls[0].url.href).toBe('https://team.atlassian.net/rest/api/3/myself');
    expect(jira.calls[0].headers.Authorization).toBe(`Basic ${Buffer.from('me@example.com:SECRET-TOKEN-1234').toString('base64')}`);

    const shown = await request('GET', '/api/connection');
    expect(shown.json()).toEqual({
      configured: true, siteUrl: input.siteUrl, email: input.email, tokenLast4: '1234', expiresOn: null,
    });
    expect(shown.body).not.toContain('SECRET-TOKEN');
    for (const file of readdirSync(dir)) {
      expect(readFileSync(join(dir, file)).includes('SECRET-TOKEN')).toBe(false);
    }
  });

  it('uses the API gateway for scoped tokens', async () => {
    const jira = fakeFetch(({ url }) => {
      if (url.pathname === '/_edge/tenant_info') return jsonResponse({ cloudId: 'abc' });
      if (url.hostname === 'api.atlassian.com') return jsonResponse({ displayName: 'Ada' });
      return jsonResponse({}, 401);
    });
    const { request, store } = testApp(jira.fetch);
    await request('PUT', '/api/connection', input);
    expect(store.getConnection()?.apiBase).toBe('https://api.atlassian.com/ex/jira/abc');
  });

  it('explains rejected credentials and saves nothing', async () => {
    const jira = fakeFetch(({ url }) =>
      url.pathname === '/_edge/tenant_info' ? jsonResponse({ cloudId: 'abc' }) : jsonResponse({}, 401));
    const { request, store } = testApp(jira.fetch);
    const res = await request('PUT', '/api/connection', input);
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toContain('Jira rejected the email or token');
    expect(store.getConnection()).toBeNull();
  });

  it('keeps the stored token when the form leaves it empty', async () => {
    const jira = okJira();
    const { request } = testApp(jira.fetch);
    await request('PUT', '/api/connection', input);
    const res = await request('PUT', '/api/connection', { ...input, token: '', expiresOn: '2027-01-01' });
    expect(res.statusCode).toBe(200);
    expect((await request('GET', '/api/connection')).json()).toMatchObject({ tokenLast4: '1234', expiresOn: '2027-01-01' });
  });

  it('does not send the stored token to a different site', async () => {
    const jira = okJira();
    const { request } = testApp(jira.fetch);
    await request('PUT', '/api/connection', input);
    const res = await request('PUT', '/api/connection', { ...input, token: '', siteUrl: 'https://other.atlassian.net' });
    expect(res.statusCode).toBe(400);
    expect(jira.calls.every((c) => c.url.hostname === 'team.atlassian.net')).toBe(true);
  });

  it('deletes the connection and the data', async () => {
    const { request, store } = testApp(okJira().fetch);
    await request('PUT', '/api/connection', input);
    await request('DELETE', '/api/connection');
    expect(store.getConnection()).toBeNull();
    expect(store.listDataSets()).toEqual([]);
  });
});

describe.skipIf(process.platform !== 'win32')('DPAPI', () => {
  it('seals and opens a secret', { timeout: 20_000 }, async () => {
    const box = dpapiSecretBox();
    const sealed = await box.seal('tökén-ção-123');
    expect(sealed).not.toContain('123');
    expect(await box.open(sealed)).toBe('tökén-ção-123');
  });

  it('works when PowerShell is not on the PATH', { timeout: 20_000 }, async () => {
    const path = process.env.PATH;
    process.env.PATH = '';
    try {
      const box = dpapiSecretBox();
      expect(await box.open(await box.seal('abc'))).toBe('abc');
    } finally {
      process.env.PATH = path;
    }
  });
});
