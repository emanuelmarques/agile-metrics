import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    env: { TZ: 'Europe/Lisbon' },
    // Writing the database takes several seconds on a busy Windows runner; the default of 5 s is too tight.
    testTimeout: 20_000,
  },
});
