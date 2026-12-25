// SEO-2B, B4-03 (audit A4): a series hub whose official English title carries a subtitle uses the short title its own row stores as an alias (L04-K1, from
// the Wikidata alias list) in the title, the H1 and the description; the full title stays in the H1 tail. Titles fit 60 characters with " | OtakuQuiz".
import { describe, expect, it } from 'vitest';

import { seriesHubMetadata, seriesShortTitle } from './series-model';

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
    expect(m.title).toBe('Demon Slayer Quiz: 6 Tests Without Spoilers');
    expect(m.description).toBe('Play 6 free Demon Slayer quizzes written by the OtakuQuiz Team. Set how far you have watched or read, and only get questions that are safe for you.');
    expect(m.openGraph).toMatchObject({ title: 'Demon Slayer Quiz | OtakuQuiz', description: '6 free Demon Slayer quizzes. Can you pass them all?' });
  });
  it('every title fits 60 characters with the brand suffix, and keeps the long wording when it fits', () => {
    for (const [title, aliases] of [['Demon Slayer: Kimetsu no Yaiba', ['Demon Slayer']], ["Frieren: Beyond Journey's End", []], ['Naruto', []], ['That Time I Got Reincarnated as a Slime', []], ['Attack on Titan', []]] as const) {
      for (const n of [1, 2, 9, 12, 140]) {
        const t = String(seriesHubMetadata(hub(title, [...aliases], n), 'https://bunnyverse.org/anime', 'OtakuQuiz').title);
        expect(`${t} | OtakuQuiz`.length, t).toBeLessThanOrEqual(60);
      }
    }
    expect(seriesHubMetadata(hub('Naruto', [], 8), 'https://bunnyverse.org/anime', 'OtakuQuiz').title).toBe('Naruto Quiz: 8 Tests Without Spoilers');
    expect(seriesHubMetadata(hub('Attack on Titan', [], 7), 'https://bunnyverse.org/anime', 'OtakuQuiz').title).toBe('Attack on Titan Quiz: 7 Tests Without Spoilers');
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
