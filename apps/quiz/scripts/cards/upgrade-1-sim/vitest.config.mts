// Runs only the simulation test of lane G (the repo's vitest.config.ts includes src/ only):
//   node_modules/.bin/vitest run --config scripts/cards/upgrade-1-sim/vitest.config.mts
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('../../..', import.meta.url)),
  resolve: { alias: { '@': fileURLToPath(new URL('../../../src', import.meta.url)) } },
  test: { environment: 'node', include: ['scripts/cards/upgrade-1-sim/sim.test.ts'] },
});
