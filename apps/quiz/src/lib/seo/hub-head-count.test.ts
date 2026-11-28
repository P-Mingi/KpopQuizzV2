// SEO-2 R1-G3 (rulebook 4.2: a number is identical in the title, meta, body, FAQ and JSON-LD of a page). The body of a kpopquiz.org hub counts
// the published quizzes it lists (SEO-2 S5); groups.quiz_count counts every insert (drafts and removed quizzes too), so the two differ. A hub says the
// published count in its title, meta description, og:description and robots; since SEO-2B (the S5 follow-up of requests/SEO2.md, owner's decision of
// 2026-11-27) a frozen hub (top-clicks-freeze.ts) does too, in main's wording; a failed read keeps the counter (never a noindex on a database blip).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import type { Group } from '@/lib/db/types';

vi.mock('@/lib/ux-v1/p3/data', () => ({ getHubQuizzes: async (id: number) => { if (id === 404) throw new Error('read failed'); return Array.from({ length: 21 }, (_, i) => ({ slug: `q${i}` })); } }));

const SRC = fileURLToPath(new URL('../..', import.meta.url));

const group = (over: Partial<Group>): Group => ({
  id: 9, name: 'KATSEYE', slug: 'katseye', fandom_name: 'EYEKON', display_color: '#111111', text_color: '#ffffff', logo_url: null,
  quiz_count: 23, // the counter, higher than the list on purpose
  total_plays: 100, seo_intro: null, is_custom: false, needs_review: false, created_by_user: false, created_at: '2025-03-05T10:00:00Z', generation: null, ...over,
});

const head = async (g: Group, published?: number | null): Promise<{ title: string; description: string; og: string; robots: unknown }> => {
  const { generateGroupQuizMetadata } = await import('@/app/(site)/[slug]/group-quiz-page');
  const m = generateGroupQuizMetadata(g, 2, published);
  return { title: String(m.title), description: String(m.description), og: String((m.openGraph as { description?: string }).description), robots: m.robots };
};

describe('R1-G3: the head of a hub says the count its body says', () => {
  it('a hub that is not frozen: title, meta description and og:description say the published count, never the counter', async () => {
    const h = await head(group({}), 21);
    expect(h.title).toContain('21');
    expect(h.description).toContain('21');
    expect(h.og).toBe('21 free KATSEYE quizzes. Can you pass them all?');
    for (const v of [h.title, h.description, h.og]) expect(v).not.toMatch(/\b23\b/);
    expect(h.robots).toBeUndefined();
  });

  it('a hub that lists no quiz is the empty page: noindex,follow, as the sitemap already leaves it out', async () => {
    expect((await head(group({}), 0)).robots).toEqual({ index: false, follow: true });
  });

  it('a failed read (null) or the flag-off page (omitted) keeps the counter: no noindex, no lost count', async () => {
    for (const p of [null, undefined]) {
      const h = await head(group({}), p);
      expect(h.title).toContain('23');
      expect(h.og).toBe('23 free KATSEYE quizzes. Can you pass them all?');
      expect(h.robots).toBeUndefined();
    }
  });

  it('SEO-2B: a frozen hub (top-clicks-freeze.ts) keeps main wording and says the published count, never the counter', async () => {
    const ateez = group({ name: 'ATEEZ', slug: 'ateez', fandom_name: 'ATINY' });
    const withList = await head(ateez, 21);
    expect(withList.title).toBe('ATEEZ Quiz: 21 Free Fan-Made Tests');
    expect(withList.description).toContain('Play 21 free ATEEZ quizzes made by fans.');
    expect(withList.og).toBe('21 free ATEEZ quizzes. Can you pass them all?');
    for (const v of [withList.title, withList.description, withList.og]) expect(v).not.toMatch(/\b23\b/);
    // A failed read keeps the counter, as on a hub that is not frozen.
    expect((await head(ateez, null)).title).toBe('ATEEZ Quiz: 23 Free Fan-Made Tests');
  });

  it('SEO-2B: a hub lifted from the list (ILLIT) says the published count in the head audit A4 wrote', async () => {
    const illit = await head(group({ name: 'ILLIT', slug: 'illit', fandom_name: 'GLLIT' }), 21);
    expect(illit.title).toBe('ILLIT Quiz: 21 Free Tests for GLLIT, Easy to Hard');
    expect(illit.og).toBe('21 free ILLIT quizzes. Can you pass them all?');
  });

  it('the route reads the count through the shared helper, the same read as the hub body, the trivia page and the share card', async () => {
    const { hubPublishedCount } = await import('./hub-count');
    expect(await hubPublishedCount(9)).toBe(21);
    expect(await hubPublishedCount(404)).toBeNull();
    const read = (rel: string): string => readFileSync(`${SRC}${rel}`, 'utf8');
    expect(read('app/(site)/[slug]/page.tsx')).toContain('UX_V1 ? hubPublishedCount(group.id) : Promise.resolve(undefined)');
    expect(read('app/(site)/[slug]/page.tsx')).toContain('generateGroupQuizMetadata(group, new Set(popular.map((q) => q.difficulty)).size, published)');
    expect(read('app/(site)/[slug]/group-trivia-page.tsx')).toContain('hubPublishedCount(group.id)');
    expect(read('app/api/og/group/[slug]/route.tsx')).toContain('await hubPublishedCount(row.id)');
  });
});
