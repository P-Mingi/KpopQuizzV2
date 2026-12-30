// SEO-2B, B4-03 (audit A4): a series hub whose official English title carries a subtitle uses the short title its own row stores as an alias (L04-K1, from
// the Wikidata alias list) in the title, the H1 and the description; the full title stays in the H1 tail. Titles fit 60 characters with " | OtakuQuiz".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { GUIDE_SERIES } from './release/pages';
import { mixHubMetadata, seriesHubMetadata, seriesShortTitle } from './series-model';

import type { SeriesHub } from './series';

const series = (title_en: string, aliases: string[]) => ({ title_en, aliases });

describe('the short title of a series', () => {
  it('is the main title before ": " only when an alias of the row holds it', () => {
    expect(seriesShortTitle(series('Demon Slayer: Kimetsu no Yaiba', ['Demon Slayer']))).toBe('Demon Slayer');
    expect(seriesShortTitle(series('Kaguya-sama: Love Is War', ['Kaguya-sama']))).toBe('Kaguya-sama');
    expect(seriesShortTitle(series("Frieren: Beyond Journey's End", []))).toBe("Frieren: Beyond Journey's End");
    expect(seriesShortTitle(series('Re:Zero', ['Re']))).toBe('Re:Zero');
    expect(seriesShortTitle(series('Attack on Titan', ['AoT']))).toBe('Attack on Titan');
    expect(seriesShortTitle({ title_en: 'Code Geass', aliases: ['Code Geass: Lelouch of the Rebellion'] })).toBe('Code Geass');
  });
});

describe('the head of a series hub (audit A4, B4-03)', () => {
  const hub = (title_en: string, aliases: string[], quizzes: number): SeriesHub => ({
    group: { id: 1, name: title_en, slug: 'demon-slayer', quiz_count: quizzes },
    series: { title_en, aliases },
    quizzes: Array.from({ length: quizzes }, (_, i) => ({ slug: `q${i}` })),
  }) as unknown as SeriesHub;

  it('Demon Slayer: the short title and the spoiler-free promise, as the audit wrote them', () => {
    const m = seriesHubMetadata(hub('Demon Slayer: Kimetsu no Yaiba', ['Demon Slayer'], 6), 'https://bunnyverse.org/anime', 'OtakuQuiz');
    expect(m.title).toBe('Demon Slayer Quiz: 6 Spoiler-Free Fan Tests');
    expect(m.description).toBe('Play 6 free Demon Slayer quizzes made by fans. Set how far you have watched or read, and only get questions that are safe for you.');
    expect(m.openGraph).toMatchObject({ title: 'Demon Slayer Quiz | OtakuQuiz', description: '6 free Demon Slayer quizzes. Can you pass them all?' });
  });
  it('every title fits 60 characters with the brand suffix, and keeps the long wording when it fits', () => {
    for (const [title, aliases] of [['Demon Slayer: Kimetsu no Yaiba', ['Demon Slayer']], ["Frieren: Beyond Journey's End", []], ['Naruto', []], ['That Time I Got Reincarnated as a Slime', []], ['Attack on Titan', []]] as const) {
      for (const n of [1, 2, 9, 12, 140]) {
        const t = String(seriesHubMetadata(hub(title, [...aliases], n), 'https://bunnyverse.org/anime', 'OtakuQuiz').title);
        expect(`${t} | OtakuQuiz`.length, t).toBeLessThanOrEqual(60);
      }
    }
    expect(seriesHubMetadata(hub('Naruto', [], 8), 'https://bunnyverse.org/anime', 'OtakuQuiz').title).toBe('Naruto Quiz: 8 Fan-Made Tests Without Spoilers');
    expect(seriesHubMetadata(hub('Attack on Titan', [], 7), 'https://bunnyverse.org/anime', 'OtakuQuiz').title).toBe('Attack on Titan Quiz: 7 Spoiler-Free Fan Tests');
  });
});

describe('the meta description of a series hub (rulebook 2.3, question 35)', () => {
  // The 20 series with a guide, with the English title and the aliases of the committed dataset (docs/anime/data/series, the source of L04-K1).
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
  const rows = GUIDE_SERIES.map((slug) => {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/anime/data/series', `${slug}.json`), 'utf8')) as { title_en?: string; aliases?: string[]; series?: { title_en: string; aliases?: string[] } };
    const row = raw.series ?? raw;
    return { slug, title_en: String(row.title_en), aliases: Array.isArray(row.aliases) ? row.aliases : [] };
  });
  const hubOf = (title_en: string, aliases: readonly string[], quizzes: number): SeriesHub => ({
    group: { id: 1, name: title_en, slug: 'x', quiz_count: quizzes },
    series: { title_en, aliases: [...aliases] },
    quizzes: Array.from({ length: quizzes }, (_, i) => ({ slug: `q${i}` })),
  }) as unknown as SeriesHub;
  const COUNTS = [1, 2, 9, 12, 140];

  it('stays between 120 and 160 characters and says made by fans, for each of the 20 series with a guide', () => {
    expect(rows).toHaveLength(20);
    for (const r of rows) {
      for (const n of COUNTS) {
        const d = String(seriesHubMetadata(hubOf(r.title_en, r.aliases, n), 'https://bunnyverse.org/anime', 'OtakuQuiz').description);
        expect(d.length, `${r.slug} ${n}: ${d}`).toBeGreaterThanOrEqual(120);
        expect(d.length, `${r.slug} ${n}: ${d}`).toBeLessThanOrEqual(160);
        expect(d, r.slug).toContain('made by fans');
        expect(d, r.slug).toContain(seriesShortTitle(r));
      }
    }
  });

  it('holds for the longest name of the 20, and for longer names than any of them', () => {
    const longest = rows.map((r) => seriesShortTitle(r)).sort((a, b) => b.length - a.length)[0]!;
    expect(longest).toBe("Frieren: Beyond Journey's End");
    for (const name of [longest, 'That Time I Got Reincarnated as a Slime', 'The Rising of the Shield Hero and the Seven Deadly Sins Season Two']) {
      for (const n of COUNTS) {
        const d = String(seriesHubMetadata(hubOf(name, [], n), 'https://bunnyverse.org/anime', 'OtakuQuiz').description);
        expect(d.length, `${name} ${n}: ${d}`).toBeGreaterThanOrEqual(120);
        expect(d.length, `${name} ${n}: ${d}`).toBeLessThanOrEqual(160);
        expect(d, name).toContain(`${name} quiz`);
        expect(d, name).toContain('made by fans');
      }
    }
    // the long wording is kept whenever it fits
    expect(seriesHubMetadata(hubOf(longest, [], 12), 'https://bunnyverse.org/anime', 'OtakuQuiz').description)
      .toBe("Play 12 free Frieren: Beyond Journey's End quizzes made by fans. Set how far you have watched or read, and only get questions that are safe for you.");
  });

  it('the mix hub description fits too', () => {
    for (const n of COUNTS) {
      const d = String(mixHubMetadata({ slug: 'anime-mix', name: 'Anime Mix', quiz_count: n }, 'https://bunnyverse.org/anime', 'OtakuQuiz').description);
      expect(d.length, d).toBeGreaterThanOrEqual(120);
      expect(d.length, d).toBeLessThanOrEqual(160);
      expect(d).toContain('made by fans');
    }
  });
});

describe('the H1 of a series hub (the slot of the shared hub)', () => {
  it('opens with the short title and keeps the full one in its tail; a series with no short title passes no H1 slot', async () => {
    const { buildSeriesSlots } = await import('@/components/anime/series-hub-slots');
    const { hubFromFixture } = await import('./test-support');
    const base = hubFromFixture('death-note');
    const SITE = { origin: 'https://bunnyverse.org/anime', brand: 'OtakuQuiz' };
    const ds = { ...base, group: { ...base.group, name: 'Demon Slayer: Kimetsu no Yaiba' }, series: { ...base.series, title_en: 'Demon Slayer: Kimetsu no Yaiba', aliases: ['Demon Slayer'] } };
    expect(buildSeriesSlots(ds, [], SITE).h1).toEqual({ main: 'Demon Slayer Quiz', tail: 'Test How Well You Know Demon Slayer: Kimetsu no Yaiba' });
    expect(buildSeriesSlots(base, [], SITE).h1).toBeUndefined();
    expect('h1' in buildSeriesSlots(base, [], SITE)).toBe(false);
  });
});
