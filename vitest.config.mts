import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    include: ['tests/readiness/**/*.test.ts'], environment: 'node',
    maxWorkers: 2, fileParallelism: false, testTimeout: 60_000,
    reporters: ['default', 'json'], outputFile: 'output/playwright/readiness/unit.json',
  },
});
