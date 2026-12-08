/**
 * SEO-2 A7-06: the list of the fan quizzes the quality floor would touch (not a gate; it reads two files and writes nothing).
 *
 *   npx tsx src/lib/seo/ugc-floor-list.cli.ts --quizzes quizzes.csv --perf Performance-Pages.csv [--write-data]
 *
 * --quizzes     the CSV of the read-only query of audit A7 annex B, with the columns slug, n_questions, total_completions, created_at, team, explained.
 * --perf        the Search Console Performance export of Pages, 3 months.
 * --write-data  print the body of src/lib/seo/ugc-floor-search.ts for that export instead of the list.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { floorListText, searchDataBody } from './ugc-floor-list';

const argv = process.argv.slice(2);
const flag = (n: string): string | undefined => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const perfPath = flag('perf');
const quizzesPath = flag('quizzes');
if (!perfPath || (!quizzesPath && !argv.includes('--write-data'))) {
  console.error('usage: ugc-floor-list.cli.ts --quizzes quizzes.csv --perf Performance-Pages.csv [--write-data]');
  process.exit(2);
}
const perf = readFileSync(resolve(perfPath), 'utf8');
if (argv.includes('--write-data')) console.log(searchDataBody(perf, new Date().toISOString().slice(0, 10)));
else console.log(floorListText(readFileSync(resolve(quizzesPath!), 'utf8'), perf, new Date()));
