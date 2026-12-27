// ADSENSE: OtakuQuiz's /leaderboard is noindex,follow and in no sitemap entry; the kpop page stays indexable.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('/leaderboard indexing', () => {
  it('anime: noindex, follow, and the anime sitemap list does not name it', () => {
    expect(read('./(anime)/leaderboard/page.tsx')).toContain('robots: { index: false, follow: true }');
    expect(read('../../../lib/site/root-files.ts')).not.toContain("'/leaderboard'");
  });

  it('kpop: unchanged', () => {
    expect(read('../../(site)/leaderboard/page.tsx')).not.toContain('index: false');
  });
});
