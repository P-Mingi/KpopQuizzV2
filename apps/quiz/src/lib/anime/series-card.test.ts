// Lot BRAND-OG-1 final review, gap 2 (SKILL.md rule 4.2, one quiz count per page): the share card of a series prints the number its page prints. The page
// reads the published quizzes of the series (loadSeriesHub); the card goes through the same read (getSeriesHub) and seriesCard(), never groups.quiz_count,
// a counter that counts drafts and never goes down (092_activity_emit.sql). The fake client below filters the quizzes table on the eq() calls it receives,
// as the database does, so a draft row is only left out if the loader asks for status = published.
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => { throw new Error('no network in a unit test'); } }));

import { ogFamily } from '@/lib/og/families';
import { treeText, bigMarkTree } from '@/lib/og/big-mark';

import { loadSeriesHub, seriesCard } from './series';
import { hubEyebrow, seriesHubMetadata } from './series-model';
import { fakeDb, hubFromFixture, tablesOf } from './test-support';

import type { SeriesDb } from './series';

type Row = Record<string, unknown>;

/** fakeDb, but the quizzes table honours eq(): the rows come back filtered like the database filters them. */
function dbWithFilteredQuizzes(quizRows: Row[], base: SeriesDb): SeriesDb {
  return {
    from(table: string) {
      if (table !== 'quizzes') return base.from(table);
      const filters: [string, unknown][] = [];
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'in', 'gt', 'lte', 'order', 'limit']) chain[m] = () => chain;
      chain.eq = (col: string, val: unknown) => { filters.push([col, val]); return chain; };
      const rows = (): Row[] => quizRows.filter((r) => filters.every(([c, v]) => c === 'site_id' || r[c] === v));
      chain.range = (from: number, to: number) => Promise.resolve({ data: rows().slice(from, to + 1), error: null });
      return chain;
    },
  };
}

describe('the series card and the series page print one quiz count', () => {
  it('counts the published quizzes, not the drafts the groups counter holds', async () => {
    const source = hubFromFixture('death-note');
    const published = source.quizzes.map((q) => ({ ...q, status: 'published', group_id: source.group.id }));
    const drafts = [1, 2, 3].map((i) => ({ ...published[0]!, slug: `draft-${i}`, status: 'draft' }));
    const group = { ...source.group, quiz_count: published.length + drafts.length + 4 }; // the counter: drafts and deleted rows included
    const db = dbWithFilteredQuizzes([...published, ...drafts], fakeDb({ ...tablesOf(source), groups: { data: group } }));

    const hub = await loadSeriesHub(db, 'death-note');
    expect(hub).not.toBeNull();
    const pageCount = hub!.quizzes.length;
    expect(pageCount).toBe(published.length);
    expect(group.quiz_count).not.toBe(pageCount);

    // what the page prints: title, og:description and eyebrow of series-model.ts
    const meta = seriesHubMetadata(hub!, 'https://otakuquiz.example', 'OtakuQuiz');
    expect(String(meta.description)).toContain(`${pageCount} free`);
    expect(hubEyebrow(pageCount)).toContain(String(pageCount));

    // what the card prints: its quiz chip
    const card = seriesCard(hub!);
    expect(card.quizCount).toBe(pageCount);
    const chip = treeText(bigMarkTree(ogFamily('anime-series', card), { rabbit: 'data:image/png;base64,AAAA' })).join(' | ');
    expect(chip).toContain(`${pageCount} quizzes`);
    expect(chip).not.toContain(`${group.quiz_count} quizzes`);
  });

  it('keeps the chip of BRAND-OG.md 2.3, and drops it for a series with no published quiz', async () => {
    const source = hubFromFixture('one-piece');
    const none = await loadSeriesHub(dbWithFilteredQuizzes([], fakeDb(tablesOf(source))), 'one-piece');
    expect(seriesCard(none!).quizCount).toBe(0);
    expect(treeText(bigMarkTree(ogFamily('anime-series', seriesCard(none!)), { rabbit: 'data:image/png;base64,AAAA' })).join(' | ')).not.toMatch(/\d+ quiz/);
  });
});
