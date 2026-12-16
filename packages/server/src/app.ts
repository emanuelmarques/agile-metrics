import { existsSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { JiraError, type Sleep } from './jira/client.ts';
import { connectionRoutes } from './routes/connection.ts';
import { dataSetRoutes } from './routes/datasets.ts';
import { jiraRoutes } from './routes/jira.ts';
import type { SecretBox } from './secrets.ts';
import { protectLocalServer } from './security.ts';
import type { Store } from './store.ts';

export interface Deps {
  store: Store;
  secrets: SecretBox;
  fetch: typeof globalThis.fetch;
  sleep: Sleep;
}

export function buildApp(deps: Deps & { port: number; webDir?: string }) {
  // Request logging stays off so that nothing sensitive is ever written out.
  const app = Fastify({ logger: false, bodyLimit: 5 * 1024 * 1024 });
  protectLocalServer(app, deps.port);
  app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    if (error instanceof JiraError) return reply.code(error.status).send({ message: error.message });
    return reply.code(error.statusCode ?? 500).send({ message: error.message });
  });
  connectionRoutes(app, deps);
  jiraRoutes(app, deps);
  dataSetRoutes(app, deps);
  if (deps.webDir && existsSync(deps.webDir)) app.register(fastifyStatic, { root: deps.webDir });
  return app;
}
