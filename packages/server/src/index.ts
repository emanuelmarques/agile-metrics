import { join } from 'node:path';
import { buildApp } from './app.ts';
import { dpapiSecretBox } from './secrets.ts';
import { openStore } from './store.ts';

const root = join(import.meta.dirname, '../../..');
const port = Number(process.env.PORT) || 4680;

const app = buildApp({
  store: openStore(process.env.DATA_DIR || join(root, 'data')),
  secrets: dpapiSecretBox(),
  fetch: globalThis.fetch,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  port,
  webDir: join(root, 'packages/web/dist'),
});

await app.listen({ host: '127.0.0.1', port });
console.log(`agile-metrics is running at http://127.0.0.1:${port}`);
