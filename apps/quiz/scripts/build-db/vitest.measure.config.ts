// Run from apps/quiz: npx vitest run -c scripts/build-db/vitest.measure.config.ts --maxWorkers=1
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const quiz = fileURLToPath(new URL('../../', import.meta.url));
export default defineConfig({
  root: quiz,
  resolve: { alias: { '@': quiz + 'src' } },
  test: { environment: 'node', include: [fileURLToPath(new URL('./measure-*.test.ts', import.meta.url))], testTimeout: 120000 },
});
