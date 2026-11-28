// SEO-2 R1-G8 (rulebook 11.2: submit added, changed and removed URLs). The /q/ pages whose <title>, H1 and meta description change in SEO-2A
// through the widened generic-title test (A7-01) keep their lastmod (a title is not a content date, rule 9.6), so the post-deploy sitemap diff
// never submits them. This lists them, for one manual IndexNow submission after the deploy. A page changes when the widened test calls its
// creator title generic and the narrow test of audit 04 (main's) did not, and its head is not frozen (top-clicks-freeze.ts: a frozen page keeps
// the narrow test). Pure (a CSV text in, text out); the command line is retitled-list.cli.ts.

import { parseCsv } from './gsc-triage';
import { isGenericGroupTitle, isGenericGroupTitleNarrow } from './generic-title';
import { isQuizHeadFrozen } from './quiz-title-overrides';

export interface RetitledRow { slug: string; title: string; groupName: string; groupSlug: string; fandomName: string | null }

/** True when SEO-2A changes the shown title of this quiz page (A7-01), false when main already qualified it, or still shows the creator's title. */
export function retitledBySeo2a(r: RetitledRow): boolean {
  if (isQuizHeadFrozen(r.slug)) return false;
  return isGenericGroupTitle(r.title, r.groupName, r.groupSlug, r.fandomName) && !isGenericGroupTitleNarrow(r.title, r.groupName, r.groupSlug);
}

/**
 * The retitled pages of `quizzesCsv`: the read-only query of docs/o1/requests/SEO2.md (R1-G8), with the columns slug, title, group_name,
 * group_slug, fandom_name.
 */
export function retitledList(quizzesCsv: string): { slugs: string[]; total: number } {
  const [head, ...body] = parseCsv(quizzesCsv).filter((r) => r.length > 1);
  const col = (name: string): number => {
    const i = (head ?? []).findIndex((h) => h.trim().toLowerCase() === name);
    if (i < 0) throw new Error(`column ${name} missing`);
    return i;
  };
  const [cSlug, cTitle, cName, cGroup, cFandom] = [col('slug'), col('title'), col('group_name'), col('group_slug'), col('fandom_name')];
  const slugs = body
    .map((r) => ({ slug: r[cSlug] ?? '', title: r[cTitle] ?? '', groupName: r[cName] ?? '', groupSlug: r[cGroup] ?? '', fandomName: r[cFandom] || null }))
    .filter((r) => r.slug !== '' && r.groupName !== '' && retitledBySeo2a(r))
    .map((r) => r.slug)
    .sort();
  return { slugs, total: body.length };
}

/** The text the command prints: two comment lines, then one URL per line (the body the IndexNow route takes with mode=urls, 100 URLs a call). */
// site-scope: an owner tool for the kpopquiz.org quiz pages only (SEO-2 R1-G8); the origin can be passed.
export function retitledListText(quizzesCsv: string, origin = 'https://kpopquiz.org'): string {
  const { slugs, total } = retitledList(quizzesCsv);
  return [
    '# SEO-2A A7-01: the /q/ pages whose title, H1 and meta description change (the widened generic-title test; frozen pages excluded)',
    `# ${slugs.length} of ${total} published quizzes`,
    ...slugs.map((s) => `${origin}/q/${s}`),
  ].join('\n');
}
