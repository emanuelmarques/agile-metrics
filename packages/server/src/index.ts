import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { buildApp } from './app.ts';
import { browserCommand, secretBoxFor } from './platform.ts';
import { openStore } from './store.ts';

const root = join(import.meta.dirname, '../../..');
const port = Number(process.env.PORT) || 4680;
const url = `http://127.0.0.1:${port}`;

/** With --open, the app is shown in the default browser. BROWSER=none turns that off. */
function openBrowser() {
  if (!process.argv.includes('--open') || process.env.BROWSER === 'none') return;
  const [command, args] = browserCommand(process.platform, url);
  spawn(command, args, { detached: true, stdio: 'ignore' })
    .on('error', () => console.log(`Open ${url} in your browser.`))
    .unref();
}

const app = buildApp({
  store: openStore(process.env.DATA_DIR || join(root, 'data')),
  secrets: secretBoxFor(process.platform),
  fetch: globalThis.fetch,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  port,
  webDir: join(root, 'packages/web/dist'),
});

try {
  await app.listen({ host: '127.0.0.1', port });
  console.log(`agile-metrics is running at ${url}. Close this window to stop it.`);
  openBrowser();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
  console.log(`Port ${port} is already in use, so agile-metrics is probably running: ${url}`);
  openBrowser();
}
