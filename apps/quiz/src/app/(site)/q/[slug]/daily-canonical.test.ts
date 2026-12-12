// SEO-2 A3-14 (A3 section 2, "hand to the kpopquiz.org technical lot: confirm every ?daily= page has the clean canonical, nothing more"). The quiz of the day is played at /q/{slug}?daily=quiz. Google
// indexes those parameter variants (31 URLs with impressions), so each one must say that the clean /q/{slug} is the page. The streak reads the mode from the query string of the running page
// (quiz-player.tsx, quiz-run.tsx, results.tsx), so the parameter stays a query parameter (a fragment would break the streak, SEO-2 T-06): the canonical is what folds the variants.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../../../${rel}`, import.meta.url)), 'utf8');

describe('A3-14: every ?daily= variant of a quiz names the clean URL as its canonical', () => {
  const page = read('app/(site)/q/[slug]/page.tsx');
  const meta = page.slice(page.indexOf('export async function generateMetadata'), page.indexOf('export async function generateMetadata') + 4000);

  it('the metadata is built from the slug alone: it never reads the query string, so no variant can get its own canonical', () => {
    expect(meta).toContain('generateMetadata({ params }: QuizPageProps)');
    expect(meta).not.toContain('searchParams');
    expect(meta).toContain('alternates: { canonical: `/q/${slug}` }');
  });

  it('the links that start the daily quiz add only ?daily=quiz (and from=), on the /q/{slug} address', () => {
    expect(read('app/(site)/daily/play/route.ts')).toContain('/q/${qotd.slug}?daily=quiz');
    expect(read('components/home/ux-v1/qotd-row.tsx')).toContain('/q/${qotd.slug}?daily=quiz&from=home');
  });

  it('the streak still reads the mode from the query string, so the parameter is not moved to a fragment', () => {
    expect(read('components/quiz/quiz-player.tsx')).toContain("new URLSearchParams(window.location.search).get('daily') === 'quiz'");
  });
});
