// SOCIAL-1 follow-up (kq-guardian on S1d, ORCH point 4): the Pinterest feed carries a Pin only while its quiz is indexable, read as the
// /q/ page reads it: published, and with NET_UGC_FLOOR on, not under the quality floor (a quiz of the freeze list is never floored).
// Runs feedXml end to end over fake reads. Every slug, id and text is INVENTED except the freeze slug, read from the real list.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QUIZ_TITLE_FROZEN } from '@/lib/seo/quiz-title-overrides';
import { UGC_FLOOR_MIN_QUESTIONS, UGC_FLOOR_SHORT_PLAYS_EXEMPT } from '@/lib/seo/ugc-quality-floor';

interface Quiz { id: string; slug: string; status: string; questions: unknown[]; created_at: string; total_completions: number; creator_id: string | null }

const state: { pins: Record<string, unknown>[]; quizzes: Quiz[]; asked: { table: string; eq: [string, unknown][]; inSlugs: string[] | null }[]; teamFails: boolean } = {
  pins: [], quizzes: [], asked: [], teamFails: false,
};

/** A chainable read that records its filters and applies eq and in, so a filter the code forgets shows in the result. */
function fakeDb() {
  return {
    from(table: string) {
      const ask = { table, eq: [] as [string, unknown][], inSlugs: null as string[] | null };
      state.asked.push(ask);
      const q = {
        select: () => q, lte: () => q, order: () => q, limit: () => q,
        eq: (c: string, v: unknown) => { ask.eq.push([c, v]); return q; },
        in: (c: string, v: string[]) => { if (c === 'slug') ask.inSlugs = v; return q; },
        then: (ok: (r: { data: unknown[]; error: null }) => unknown) => {
          const rows = table === 'quizzes'
            ? state.quizzes.filter((r) => (ask.inSlugs ?? []).includes(r.slug) && ask.eq.every(([c, v]) => (r as unknown as Record<string, unknown>)[c] === v))
            : state.pins;
          return Promise.resolve({ data: rows, error: null }).then(ok);
        },
      };
      return q;
    },
  };
}

vi.mock('next/cache', () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => fakeDb(), createServiceRoleClient: () => fakeDb() }));
vi.mock('./store', () => ({ socialDb: () => fakeDb() }));
vi.mock('@/lib/site/scope', () => ({ forSite: <T>(q: T) => q }));
vi.mock('@/lib/editorial/accounts', () => ({ getTeamIds: () => (state.teamFails ? Promise.reject(new Error('down')) : Promise.resolve(new Set<string>())) }));
// An explanation date for every quiz: rule (b) of the floor never applies here, so only the question count can floor a quiz.
vi.mock('@/lib/db/queries/quiz-explanations', () => ({ getQuizExplainedAt: () => Promise.resolve('2026-11-01T00:00:00.000Z') }));

const { feedXml } = await import('./feed');

const frozen = QUIZ_TITLE_FROZEN[0]!;
const img = { path: 'k/1.jpg', url: 'https://storage.invented/social-media/k/1.jpg', alt: 'x', mime: 'image/jpeg', width: 1000, height: 1500, bytes: 1234, sha256: 'a'.repeat(64) };
const pin = (n: number, slug: string) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, title: `Invented ${n}`, caption: 'Invented caption', scheduled_at: '2026-12-20T10:00:00.000Z', media: [img],
  link_url: `https://kpopquiz.org/q/${slug}?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz`,
});
const quiz = (slug: string, questions: number, over: Partial<Quiz> = {}): Quiz => ({
  id: `id-${slug}`, slug, status: 'published', questions: Array.from({ length: questions }, () => ({})), created_at: '2025-01-01T00:00:00.000Z',
  total_completions: 0, creator_id: null, ...over,
});
const guids = (xml: string): string[] => [...xml.matchAll(/<guid isPermaLink="false">([^<]+)<\/guid>/g)].map((m) => m[1]!.slice(-1));

beforeEach(() => {
  state.asked = [];
  state.teamFails = false;
  state.pins = [pin(1, 'invented-full'), pin(2, 'invented-thin'), pin(3, 'invented-thin-played'), pin(4, frozen), pin(5, 'invented-draft')];
  state.quizzes = [
    quiz('invented-full', UGC_FLOOR_MIN_QUESTIONS),
    quiz('invented-thin', UGC_FLOOR_MIN_QUESTIONS - 1),
    quiz('invented-thin-played', UGC_FLOOR_MIN_QUESTIONS - 1, { total_completions: UGC_FLOOR_SHORT_PLAYS_EXEMPT }),
    quiz(frozen, 1),
    quiz('invented-draft', 10, { status: 'draft' }),
  ];
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('Pinterest feed and the UGC quality floor', () => {
  it('floor on: drops the thin quiz, keeps the full one, the thin one played enough, and the frozen one; never an unpublished quiz', async () => {
    vi.stubEnv('NET_UGC_FLOOR', '1');
    expect(guids(await feedXml('bts-quiz'))).toEqual(['1', '3', '4']);
    const read = state.asked.find((a) => a.table === 'quizzes')!;
    expect(read.eq).toContainEqual(['status', 'published']);
    expect(read.inSlugs).toEqual(['invented-full', 'invented-thin', 'invented-thin-played', frozen, 'invented-draft']);
  });
  it('floor off: every published quiz stays, the unpublished one still goes', async () => {
    vi.stubEnv('NET_UGC_FLOOR', '0');
    expect(guids(await feedXml('bts-quiz'))).toEqual(['1', '2', '3', '4']);
  });
  it('a failed read of the Team accounts floors nothing more than the question count does', async () => {
    vi.stubEnv('NET_UGC_FLOOR', '1');
    state.teamFails = true;
    expect(guids(await feedXml('bts-quiz'))).toEqual(['1', '3', '4']);
  });
  it('no due Pin: no quiz read at all, an empty channel', async () => {
    state.pins = [];
    const xml = await feedXml('bts-quiz');
    expect(xml).toContain('<channel>');
    expect(xml).not.toContain('<item>');
    expect(state.asked.some((a) => a.table === 'quizzes')).toBe(false);
  });
});
