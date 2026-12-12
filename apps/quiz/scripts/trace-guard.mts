// HOTFIX-1 (2026-12-12): fails the build when a server function would ship a package.json that turns the built pages into ES modules.
// Next writes its pages as CommonJS and marks .next with {"type":"commonjs"}, but Vercel does not ship that file. A function works because no other package.json
// comes with it. When one entry traces apps/quiz/package.json ("type": "module"), every page that shares its function answers 500 (ERR_REQUIRE_ESM), not only
// that entry: this took the three sites down on 2026-12-11. The usual cause is a file read whose path the bundler cannot resolve (readFileSync(MAP[key])): it
// then traces the whole project, next.config.ts included.
//   tsx scripts/trace-guard.mts [path to .next]   (run by "npm run build", after next build)
import path from 'node:path';

import { traceProblems } from '../src/lib/trace/trace-guard';

const dist = path.resolve(process.argv[2] ?? '.next');
const { entries, problems } = traceProblems(dist);
if (entries === 0) {
  console.error(`trace-guard: FAIL, no .nft.json under ${dist}/server (run it after next build)`);
  process.exit(1);
}
if (problems.length > 0) {
  console.error(`trace-guard: FAIL, ${problems.length} of ${entries} server entries trace files that must not be in a function:`);
  for (const p of problems) console.error(`  ${p.entry}: ${p.files.join(', ')} (${p.total} files traced)`);
  console.error('Read each file through a literal path: readFileSync(join(process.cwd(), \'public\', \'a.png\')), never readFileSync(MAP[key]). See the "whole project was traced" warning of next build.');
  process.exit(1);
}
console.log(`trace-guard: OK, ${entries} server entries, none traces the project's package.json or next.config`);
