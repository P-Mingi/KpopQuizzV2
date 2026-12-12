import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { AWARD_SHOWS, AWARD_SHOWS_CHECKED, AWARD_SHOWS_SEASON, calendarAnswer, calendarSpan, showDates } from './award-shows';
import { themeBySlug } from './general-themes';

// SEO-2B, A6-05: /kpop-awards-quiz is the year-end awards page (no new URL). Its head names the calendar it holds, its intro stays 40 to 60
// words with the primary phrase, and the page carries an HTML table of the shows, one source link per row (never a lead site), the visible
// "Updated" month and dateModified agreeing.

const LEADS = /soompi|allkpop|topstarnews|koreaboo|kprofiles/i;
const DASHES = /[\u2013\u2014\u2026]/;
const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

const HUB = vi.hoisted(() => ['k-pop-awards-and-records-true-or-false', 'k-pop-music-shows-true-or-false', 'k-pop-albums-that-sold-millions'].map((slug, i) => ({
  slug, title: `Quiz ${i}`, quiz_type: 'true_false', difficulty: ['easy', 'medium', 'hard'][i]!, play_count: 10, like_count: 0,
  total_score_sum: 10, total_completions: 2, question_count: 10, created_at: '2026-10-01T00:00:00Z',
})));
vi.mock('@/lib/db/queries/groups', () => ({ getGroupBySlug: async () => ({ id: 1, slug: 'general-kpop', name: 'General K-pop' }) }));
vi.mock('@/lib/ux-v1/p3/data', () => ({ getHubQuizzes: async () => HUB }));
vi.mock('@/lib/ux-v1/p3/reads', async (orig) => ({ ...(await orig<object>()), failClosed: async () => {} }));

describe('the calendar data', () => {
  it('every show is dated, placed and sourced, in date order, with no lead site and no dash', () => {
    let last = '';
    for (const s of AWARD_SHOWS) {
      expect(s.start <= s.end, s.name).toBe(true);
      expect(s.start >= last, s.name).toBe(true);
      last = s.start;
      expect(s.sources.length, s.name).toBeGreaterThan(0);
      for (const src of s.sources) expect(src.url, s.name).not.toMatch(LEADS);
      expect(`${s.name} ${s.place} ${showDates(s)}`, s.name).not.toMatch(DASHES);
    }
    expect(showDates({ start: '2026-11-14', end: '2026-11-15' })).toBe('November 14 and 15, 2026');
    expect(showDates({ start: '2026-12-18', end: '2026-12-18' })).toBe('December 18, 2026');
    expect(calendarAnswer()).toBe('The K-pop year-end season of winter 2026 to 2027 runs from the 2026 Melon Music Awards on November 14 and 15, 2026 to the 41st Golden Disc Awards on January 9 and 10, 2027. The table lists each show with its date, its place and its source.');
  });

  it('the theme head names the calendar and keeps the rules of the theme pages', () => {
    const t = themeBySlug('kpop-awards-quiz')!;
    expect(t.title).toBe('K-pop Awards Quiz and Year-End Shows Calendar');
    expect(`${t.title} | KpopQuiz`.length).toBeLessThanOrEqual(60);
    expect(t.description).toMatch(/MAMA, MMA, Golden Disc/);
    expect(words(t.intro.replace('{count}', '9'))).toBeGreaterThanOrEqual(40);
    expect(words(t.intro.replace('{count}', '9'))).toBeLessThanOrEqual(60);
  });

  it('the intro dates the calendar from the same first and last shows as the table, read from the data (check S2B-ADV-09)', () => {
    const t = themeBySlug('kpop-awards-quiz')!;
    const first = AWARD_SHOWS[0]!;
    const last = AWARD_SHOWS[AWARD_SHOWS.length - 1]!;
    expect(calendarSpan()).toBe(`${AWARD_SHOWS_SEASON}, from the ${first.name} to the ${last.name}`);
    expect(t.intro).toContain(`a sourced calendar dates the year-end shows of ${calendarSpan()}.`);
    expect(calendarAnswer()).toContain(`runs from the ${first.name} on`);
    expect(t.intro).not.toMatch(/from MAMA/);
  });
});

describe('the rendered page', () => {
  it('holds the question heading, its answer, the table with a source per row, and an "Updated" month equal to dateModified', async () => {
    const { renderThemePage } = await import('@/components/group/ux-v1/theme-page');
    const html = renderToString(await renderThemePage('kpop-awards-quiz'));
    expect(html).toContain('When are the K-pop year-end shows of winter 2026 to 2027?');
    expect(html).toContain(calendarAnswer().replace(/'/g, '&#x27;'));
    const table = html.split('<table class="kg-table">')[1]!.split('</table>')[0]!;
    expect((table.match(/<tr>/g) ?? []).length).toBe(AWARD_SHOWS.length + 1);
    for (const s of AWARD_SHOWS) for (const src of s.sources) expect(table).toContain(`href="${src.url.replace(/&/g, '&amp;')}"`);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!) as Record<string, unknown>);
    const page = ld.find((b) => b['@type'] === 'CollectionPage') as { dateModified: string; description: string };
    expect(page.dateModified).toBe(AWARD_SHOWS_CHECKED);
    expect(html).toContain('Updated <b>November 2026</b>');
    expect(page.description).toContain('a sourced calendar dates the year-end shows of winter 2026 to 2027');
  });
});
