import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const port = 4699;

export default defineConfig({
  testDir: 'e2e',
  // One server and one data folder are shared by all tests.
  workers: 1,
  reporter: 'list',
  // Windows already has Edge. Elsewhere, run "npx playwright install chromium" once.
  use: { baseURL: `http://127.0.0.1:${port}`, channel: process.platform === 'win32' ? 'msedge' : undefined },
  webServer: {
    command: 'node packages/server/src/index.ts',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    env: { PORT: String(port), DATA_DIR: join(tmpdir(), 'agile-metrics-e2e') },
  },
});
