/**
 * SEO-2 R1-G8: the /q/ pages SEO-2A retitles (A7-01), for one manual IndexNow submission after the deploy (not a gate; it reads one file and writes nothing).
 *
 *   npx tsx src/lib/seo/retitled-list.cli.ts --quizzes retitle-quizzes.csv > retitled-urls.txt
 *
 * --quizzes  the CSV of the read-only query of docs/o1/requests/SEO2.md (R1-G8), with the columns slug, title, group_name, group_slug, fandom_name.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { retitledListText } from './retitled-list';

const argv = process.argv.slice(2);
const i = argv.indexOf('--quizzes');
const path = i >= 0 ? argv[i + 1] : undefined;
if (!path) {
  console.error('usage: retitled-list.cli.ts --quizzes retitle-quizzes.csv');
  process.exit(2);
}
console.log(retitledListText(readFileSync(resolve(path), 'utf8')));
