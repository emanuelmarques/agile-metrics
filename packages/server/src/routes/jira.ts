import type { FastifyInstance } from 'fastify';
import type { Deps } from '../app.ts';
import { connectedClient } from '../jira/sync.ts';

/** Lists used to set up a data set. */
export function jiraRoutes(app: FastifyInstance, deps: Deps) {
  type Query = { Querystring: { q?: string } };
  const text = (q: string | undefined) => (q ?? '').slice(0, 200);

  app.get<Query>('/api/jira/boards', async (request) => {
    const { client } = await connectedClient(deps);
    const page = await client.get('/rest/agile/1.0/board', { maxResults: 50, name: text(request.query.q) });
    return page.values.map((b: any) => ({ id: b.id, name: b.location?.displayName ? `${b.name} (${b.location.displayName})` : b.name }));
  });
  app.get<Query>('/api/jira/projects', async (request) => {
    const { client } = await connectedClient(deps);
    const page = await client.get('/rest/api/3/project/search', { maxResults: 50, query: text(request.query.q) });
    return page.values.map((p: any) => ({ id: p.key, name: `${p.name} (${p.key})` }));
  });
  app.get<Query>('/api/jira/filters', async (request) => {
    const { client } = await connectedClient(deps);
    const page = await client.get('/rest/api/3/filter/search', { maxResults: 50, filterName: text(request.query.q) });
    return page.values.map((f: any) => ({ id: String(f.id), name: f.name }));
  });
  app.get('/api/jira/fields', async () => {
    const { client } = await connectedClient(deps);
    const fields = await client.get('/rest/api/3/field');
    return fields.filter((f: any) => f.custom && f.name !== 'Flagged').map((f: any) => ({ id: f.id, name: f.name }));
  });
}
