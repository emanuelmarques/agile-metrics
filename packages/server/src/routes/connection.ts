import type { FastifyInstance } from 'fastify';
import type { Deps } from '../app.ts';
import { detectApiBase, validateSiteUrl } from '../jira/client.ts';

interface ConnectionInput {
  siteUrl?: string;
  email?: string;
  token?: string;
  expiresOn?: string | null;
}

export function connectionRoutes(app: FastifyInstance, { store, secrets, fetch, sleep }: Deps) {
  app.get('/api/connection', async () => {
    const c = store.getConnection();
    if (!c) return { configured: false };
    return { configured: true, siteUrl: c.siteUrl, email: c.email, tokenLast4: c.tokenLast4, expiresOn: c.expiresOn };
  });

  app.put<{ Body: ConnectionInput }>('/api/connection', async (request, reply) => {
    const body = request.body ?? {};
    const current = store.getConnection();
    let siteUrl: string;
    try {
      siteUrl = validateSiteUrl(body.siteUrl ?? '');
    } catch (error) {
      return reply.code(400).send({ message: (error as Error).message });
    }
    const email = (body.email ?? '').trim();
    let token = (body.token ?? '').trim();
    if (!token && current) {
      // The stored token only ever goes back to the site and account it was entered for.
      if (current.siteUrl !== siteUrl || current.email !== email) {
        return reply.code(400).send({ message: 'Enter the token again when the address or email changes.' });
      }
      token = await secrets.open(current.sealedToken);
    }
    if (!email || !token) return reply.code(400).send({ message: 'Email and API token are required.' });
    const expiresOn = /^\d{4}-\d{2}-\d{2}$/.test(body.expiresOn ?? '') ? body.expiresOn! : null;

    const { apiBase, userName } = await detectApiBase({ siteUrl, email, token }, fetch, sleep);
    store.setConnection({ siteUrl, email, apiBase, expiresOn, sealedToken: await secrets.seal(token), tokenLast4: token.slice(-4) });
    return { userName };
  });

  app.delete('/api/connection', async () => {
    store.deleteAll();
    return { ok: true };
  });
}
