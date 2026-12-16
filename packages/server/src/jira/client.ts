export class JiraError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Credentials {
  apiBase: string;
  email: string;
  token: string;
}

export type Sleep = (ms: number) => Promise<void>;

export interface JiraClient {
  get<T = any>(path: string, query?: Record<string, string | number>): Promise<T>;
  post<T = any>(path: string, body: unknown): Promise<T>;
}

const MAX_ATTEMPTS = 5;

export function validateSiteUrl(input: string): string {
  const text = input.trim();
  const invalid = new Error('Enter your Jira Cloud address, for example https://your-team.atlassian.net');
  let url: URL;
  try {
    url = new URL(text.includes('://') ? text : `https://${text}`);
  } catch {
    throw invalid;
  }
  const ok = url.protocol === 'https:' && url.hostname.endsWith('.atlassian.net') && !url.username && !url.port;
  if (!ok) throw invalid;
  return url.origin;
}

function describe(status: number, detail: string): string {
  if (status === 401) return 'Jira rejected the email or token. The token may have expired or been revoked.';
  if (status === 403) return `Your Jira account does not have permission for this. ${detail}`.trim();
  if (status === 404) return `Jira could not find what was asked for. ${detail}`.trim();
  if (status === 429) return 'Jira is limiting requests right now. Wait a few minutes and sync again.';
  return `Jira answered with error ${status}. ${detail}`.trim();
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { errorMessages?: string[] };
    return body.errorMessages?.join(' ') ?? '';
  } catch {
    return '';
  }
}

export function createJiraClient(credentials: Credentials, fetch: typeof globalThis.fetch, sleep: Sleep): JiraClient {
  const authorization = `Basic ${Buffer.from(`${credentials.email}:${credentials.token}`).toString('base64')}`;

  async function request(method: string, path: string, search: string, body?: unknown): Promise<any> {
    const url = `${credentials.apiBase}${path}${search}`;
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, {
          method,
          // The token must never follow a redirect to another host.
          redirect: 'error',
          headers: {
            Authorization: authorization,
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        if (attempt < MAX_ATTEMPTS) {
          await sleep(1000 * 2 ** (attempt - 1));
          continue;
        }
        throw new JiraError(502, 'Could not reach Jira. Check your network connection and the Jira address.');
      }
      if (response.ok) return response.json();
      if ((response.status === 429 || response.status === 503) && attempt < MAX_ATTEMPTS) {
        const retryAfter = Number(response.headers.get('retry-after'));
        await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** (attempt - 1));
        continue;
      }
      let message = describe(response.status, await errorDetail(response));
      // Which request failed tells what is missing. The address and the search text are left out.
      if (response.status !== 401 && response.status !== 429) message += ` (Request: ${method} ${path})`;
      throw new JiraError(response.status, message);
    }
  }

  return {
    get: (path, query) => {
      const search = query ? `?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}` : '';
      return request('GET', path, search);
    },
    post: (path, body) => request('POST', path, '', body),
  };
}

/** Classic tokens work on the site address; scoped tokens only work through the Atlassian API gateway. */
export async function detectApiBase(
  input: { siteUrl: string; email: string; token: string },
  fetch: typeof globalThis.fetch,
  sleep: Sleep,
): Promise<{ apiBase: string; userName: string }> {
  const attempt = async (apiBase: string) => {
    const client = createJiraClient({ apiBase, email: input.email, token: input.token }, fetch, sleep);
    const me = await client.get<{ displayName: string }>('/rest/api/3/myself');
    return { apiBase, userName: me.displayName };
  };
  try {
    return await attempt(input.siteUrl);
  } catch (error) {
    if (!(error instanceof JiraError) || error.status !== 401) throw error;
    const info = await fetch(`${input.siteUrl}/_edge/tenant_info`, { redirect: 'error' }).catch(() => null);
    const cloudId = info?.ok ? ((await info.json()) as { cloudId?: string }).cloudId : undefined;
    if (!cloudId || !/^[\w-]+$/.test(cloudId)) throw error;
    return attempt(`https://api.atlassian.com/ex/jira/${cloudId}`);
  }
}
