// SEO-2 R2-02 (A7-04; owner rule: no idol photo without a verified licence; rulebook 0 and 6.5). A quiz cover that names a file of public/idols
// (no recorded source or licence) is read as no cover by every reader that maps quizzes.cover_image_url itself, not only by getQuizBySlug and
// toQuizCardData: the search overlay of every page (lib/ux-v1/p11/search.ts quizView, drawn by search-results.tsx), the legacy lists and the
// browse search (/api/quizzes, /api/quizzes/search), the liked list (/api/quizzes/liked), /search, the challenge picker (/api/ux-v1/p8/my-results)
// and the challenge card of a community post (lib/ux-v1/p8/feed.ts, post.ts). The reads are stubbed with a fake fetch; fixtures use invented
// handles only.
// Owner, 2026-12-12 ("put them back now"): the group photo of a quiz without a cover may again be one of the 33 listed group files of public/idols
// (UNRECORDED_GROUP_PHOTO_FILES). The stored cover itself is still read as no cover, and a member portrait still never shows.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

const SRC = fileURLToPath(new URL('../..', import.meta.url));
const OWN = 'https://proj.supabase.co/storage/v1/object/public/quiz-images/own-cover.webp';
const COVERS = ['/idols/BTS.jpg', 'https://kpopquiz.org/idols/Jin%20BTS.jpg', '/idols/RM BTS.jpg', OWN];

const quizRow = (i: number, cover: string): Record<string, unknown> => ({
  id: `q${i}`, slug: `bts-cover-${i}`, title: `BTS cover quiz ${i}`, quiz_type: 'multiple_choice', difficulty: 'easy', language: 'en', play_count: 100 - i,
  total_score_sum: 10, total_completions: 2, like_count: 0, question_count: 5, created_at: '2026-10-01T00:00:00Z', questions: [], cover_image_url: cover,
  groups: { name: 'BTS', slug: 'bts', display_color: '#7c3aed', text_color: '#fff', logo_url: null, fandom_name: 'ARMY' },
  profiles: { username: 'mingi', avatar_url: null, avatar_bg: '#222', avatar_text: '#fff', xp: 1 },
});
const ROWS = COVERS.map((c, i) => quizRow(i, c));

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/ux-v1/p3/data', () => ({ getGroupsIndex: async () => [{ slug: 'bts', name: 'BTS', quizzes: 4, plays: 10, photo: null }], getPlayableSongs: async () => ({}) }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const record = async (input: unknown, init?: { method?: string }): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as { url: string }).url;
    const table = new URL(href).pathname.split('/').pop();
    const rows = table === 'quizzes' ? ROWS : [];
    const range = `0-${Math.max(rows.length - 1, 0)}/${rows.length}`;
    if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': range } });
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json', 'content-range': range } });
  };
  const client = createClient('http://127.0.0.1:9', 'o1-fake-anon-key', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: record as unknown as typeof fetch } });
  return { createPublicReadClient: () => client, createServiceRoleClient: () => client, createServerClient: async () => client };
});

const IDOLS = /idols(?:\/|%2F)/i;

describe('R2-02: no reader of quiz covers hands out a file of public/idols', () => {
  it('the search overlay (popular lists and a query): the thumb is the own cover or the group photo, never the public/idols file the cover names', async () => {
    const { popularSearch, searchCatalog } = await import('@/lib/ux-v1/p11/search');
    const { groupPhotoUrl } = await import('@/lib/ux-v1/a0/group-photos');
    const group = groupPhotoUrl('bts');
    expect(group).toBe('/idols/BTS.jpg');
    for (const res of [await popularSearch(), await searchCatalog('bts')]) {
      expect(res.quizzes.length).toBe(COVERS.length);
      // Every quiz but the one with its own cover falls back to the same group photo: the two member portraits (Jin, RM) are never handed out.
      for (const q of res.quizzes) expect([OWN, group], q.href).toContain(q.thumb);
      expect(res.quizzes.filter((q) => q.thumb === OWN)).toHaveLength(1);
      expect(JSON.stringify(res)).not.toMatch(/Jin|RM(?:%20| )BTS/);
    }
  });

  it('/api/quizzes and /api/quizzes/search (the legacy lists and the browse search): cover_image_url is null for a public/idols file', async () => {
    const { NextRequest } = await import('next/server');
    const list = (await import('@/app/api/quizzes/route')).GET;
    const search = (await import('@/app/api/quizzes/search/route')).GET;
    for (const [get, url] of [[list, 'https://kpopquiz.org/api/quizzes?tab=new'], [search, 'https://kpopquiz.org/api/quizzes/search?q=bts']] as const) {
      const body = JSON.stringify(await (await get(new NextRequest(url))).json());
      expect(body, url).not.toMatch(IDOLS);
      expect(body, url).toContain(OWN);
    }
  });

  it('the readers that need a session or a post map the cover through recordedPhotoOrNull (my-results, liked, /search, the challenge cards)', () => {
    const read = (rel: string): string => readFileSync(`${SRC}${rel}`, 'utf8');
    const wired: Array<[string, string]> = [
      ['app/api/ux-v1/p8/my-results/route.ts', 'thumb: recordedPhotoOrNull(q.cover_image_url) ?? groupPhotoUrl('],
      ['app/api/quizzes/liked/route.ts', 'cover_image_url: recordedPhotoOrNull(q.cover_image_url),'],
      ['lib/ux-v1/p8/feed.ts', 'coverUrl: recordedPhotoOrNull(q.cover_image_url)'],
      ['lib/ux-v1/p8/post.ts', 'coverUrl: recordedPhotoOrNull(quiz.cover_image_url)'],
    ];
    for (const [file, line] of wired) expect(read(file), file).toContain(line);
  });

  it('/search shows no quiz cover at all since UX-1 T1 (prototype C draws its quiz rows with the group square): it never reads cover_image_url', () => {
    const page = readFileSync(`${SRC}app/(site)/search/page.tsx`, 'utf8');
    expect(page).not.toContain('cover_image_url');
    expect(page).not.toContain('QuizCard');
  });
});
