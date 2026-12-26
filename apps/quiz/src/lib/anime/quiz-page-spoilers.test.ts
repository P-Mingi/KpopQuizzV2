// A5 as of 2026-12-26: "never visible without a click". The anime quiz page is rendered whole: every question is in the
// server HTML, the ones above arc 0 only inside closed <details> under data-nosnippet, and the JSON-LD holds arc 0 only.

import { createElement } from 'react';
import { PassThrough } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordingDb } from '@/lib/site/test-recorder';

import type { RecordedQuery } from '@/lib/site/test-recorder';

vi.setConfig({ testTimeout: 60_000 });

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn, revalidatePath: () => undefined }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => state.db, createServiceRoleClient: () => state.db, createClient: async () => state.db, createServerSupabaseClient: async () => state.db }));
vi.mock('@/lib/anime/release/source', () => ({ pendingRows: async () => [] }));
vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => createElement('img', { src: p.src as string, alt: p.alt as string }) }));
// The game island loads on the client; here it only has to hand its server-rendered children through.
vi.mock('@/components/quiz/ux-v1/islands', () => {
  const none = (): null => null;
  return { P4Run: ({ children }: { children: React.ReactNode }) => children, P4Follow: none, P4HofMine: none, P4ReportButton: none, P4StartActions: none, P4StickyStart: none };
});
vi.mock('next/font/google', () => {
  const face = (): { className: string; variable: string; style: { fontFamily: string } } => ({ className: 'f', variable: 'v', style: { fontFamily: 'x' } });
  return { Archivo: face, Big_Shoulders: face, DM_Mono: face, DM_Sans: face, Martian_Mono: face, Unbounded: face };
});
vi.mock('next/navigation', async (orig) => ({
  ...(await orig<object>()),
  useRouter: () => ({ push: () => undefined, replace: () => undefined, prefetch: () => undefined, refresh: () => undefined, back: () => undefined }),
  usePathname: () => '/', useSearchParams: () => new URLSearchParams(), useParams: () => ({}),
}));

const SLUG = 'faces-of-konoha-who-is-this-ninja';
const question = (i: number, arc: number): Record<string, unknown> => ({
  question: `Prompt number ${i} of the quiz?`, clues: [`First clue ${i} here`], options: [`Option A${i}`, `Option B${i}`], correct: 1,
  fun_fact: `Fun fact number ${i} here.`, ...(arc > 0 ? { spoiler: { arc, scope: 'both' } } : {}),
});

beforeEach(() => {
  vi.resetModules();
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SITE_ID: 'anime', NEXT_PUBLIC_UX_V1: '1', NET_INDEXING: '1' })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock('@/lib/anime/series'); vi.doUnmock('@/lib/db/queries/quizzes'); vi.doUnmock('@/lib/ux-v1/p4/queries'); });

function render(el: React.ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const out = new PassThrough();
    let text = '';
    out.on('data', (c: Buffer) => { text += c.toString('utf8'); });
    // React marks the seam between two adjacent text nodes with an empty comment.
    out.on('end', () => resolve(text.replaceAll('<!-- -->', '')));
    const stream = renderToPipeableStream(el, { onAllReady: () => stream.pipe(out), onError: reject, onShellError: reject });
  });
}

async function page(arcs: number[], plays = 15, stored = 0, completions = 0, slug = SLUG, quizType = 'guess_from_clues'): Promise<{ html: string; meta: string }> {
  const quiz = {
    id: 'q1', slug, title: 'Faces of Konoha: Who Is This Ninja?', description: '', status: 'published', quiz_type: quizType, difficulty: 'medium',
    play_count: plays, like_count: 0, question_count: arcs.length, questions: arcs.map((a, i) => question(i + 1, a)), settings: {}, language: 'en',
    created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', creator_id: 'u1', group_id: 1, total_completions: completions, total_score_sum: completions,
    group_name: 'Death Note', group_slug: 'death-note', creator_username: 'writer', fandom_name: '',
  };
  state.db = recordingDb({ series: (_: RecordedQuery) => [], groups: [], quizzes: (_: RecordedQuery) => [quiz], trivia: (_: RecordedQuery) => [] });
  vi.doMock('@/lib/anime/series', async (orig) => {
    const { hubFromFixture } = await import('@/lib/anime/test-support');
    const base = hubFromFixture('death-note', { trivia: 0 });
    const quizzes = stored > 0 ? [{ ...base.quizzes[0]!, slug: SLUG, spoiler_arc_ord: stored, spoiler_scope: 'both' as const }] : [];
    return { ...(await orig<object>()), getSeriesHub: async () => ({ ...base, quizzes }), getRelatedSeries: async () => [] };
  });
  vi.doMock('@/lib/db/queries/quizzes', async (orig) => ({ ...(await orig<object>()), getQuizBySlug: async () => quiz }));
  vi.doMock('@/lib/ux-v1/p4/queries', async (orig) => ({
    ...(await orig<object>()),
    getP4HallOfFame: async () => [{ person: null, score: 3, total: 9, timeSeconds: 20 }],
  }));
  const { default: QuizPage, generateMetadata } = await import('@/app/sites/[site]/(anime)/q/[slug]/page');
  const params = Promise.resolve({ slug });
  return { html: await render(await QuizPage({ params })), meta: JSON.stringify(await generateMetadata({ params })) };
}

/** The closed blocks, and the HTML with them and every script cut out: what is on screen or behind the older accordions. */
function split(html: string): { blocks: string[]; rest: string; jsonLd: string } {
  const re = /<div data-nosnippet=""><details class="p4-acc p4-review anime-o3-spoil">[\s\S]*?<\/details><\/div>/g;
  return {
    blocks: html.match(re) ?? [],
    rest: html.replace(re, '').replace(/<script[\s\S]*?<\/script>/g, ''),
    jsonLd: (html.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g) ?? []).join(''),
  };
}

describe('the anime quiz page: never visible without a click', () => {
  it('a quiz with every question above arc 0 has them all in the HTML, only in closed data-nosnippet blocks', async () => {
    const { html, meta } = await page([1, 2, 2]);
    const { blocks, rest, jsonLd } = split(html);
    expect(blocks).toHaveLength(2);
    for (const block of blocks) expect(block).not.toMatch(/<details[^>]* open/);
    expect(blocks[0]).toContain('Spoilers for Death Note up to Part 2: open to read 3 questions<');
    expect(blocks[1]).toContain('Spoilers for Death Note up to Part 2: open to read 3 questions and their answers<');
    for (const i of [1, 2, 3]) {
      for (const text of [`Prompt number ${i} of the quiz?`, `Fun fact number ${i} here.`]) {
        expect(blocks[0]).toContain(text);
        expect(blocks[1]).toContain(text);
        expect(rest).not.toContain(text);
        expect(jsonLd).not.toContain(text);
        expect(meta).not.toContain(text);
      }
      expect(blocks[0]).toContain(`First clue ${i} here`);
      expect(rest).not.toContain(`First clue ${i} here`);
      expect(rest).not.toContain(`Option B${i}`);
    }
  });

  it('keeps arc 0 questions outside the blocks and in the JSON-LD, in the order: H1, answer, note, arc 0, blocks', async () => {
    const { html } = await page([0, 2, 0]);
    const { blocks, rest, jsonLd } = split(html);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain('open to read 1 question<');
    expect(blocks[1]).toContain('open to read 1 question and its answer<');
    expect(jsonLd).toContain('Prompt number 1 of the quiz?');
    expect(jsonLd).not.toContain('Prompt number 2 of the quiz?');
    expect(rest).toContain('Prompt number 3 of the quiz?');
    expect(rest).not.toContain('Prompt number 2 of the quiz?');
    expect(html).toContain('Show 2 questions without spoilers');
    const at = ['<h1', 'class="anime-o3-answer"', 'class="anime-o3-interstitial"', 'Prompt number 1 of the quiz?', 'anime-o3-spoil'].map((s) => html.replace(/<script[\s\S]*?<\/script>/g, '').indexOf(s));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('says question in the singular when one question is left without spoilers', async () => {
    const { html } = await page([0, 2, 2]);
    expect(html).toContain('Show 1 question without spoilers');
    expect(html).not.toContain('Show 1 questions');
  });

  it('shows the note once as a paragraph, the answer paragraph in place of the template sentence, and the anime words', async () => {
    const { html } = await page([0, 2], 15);
    const rest = split(html).rest;
    expect(rest.split('This quiz can spoil').length - 1).toBe(1);
    expect(rest).toContain('<aside class="anime-o3-interstitial"><div data-nosnippet=""><p>This quiz can spoil Death Note: it covers Part 2.</p></div></aside>');
    expect(rest).not.toMatch(/<h2[^>]*>[^<]*can spoil/);
    expect(rest.split('>Spoiler shield<').length - 1).toBe(1);
    expect(rest).not.toContain('Test your Death Note knowledge');
    expect(rest).toContain('Anonymous player');
    expect(rest).not.toContain('>someone<');
  });

  it('the note and the summaries name one arc, the higher of the stored level and the tags', async () => {
    const { html } = await page([0, 1], 15, 2);
    expect(html).toContain('This quiz can spoil Death Note: it covers Part 2.');
    expect(split(html).blocks[0]).toContain('Spoilers for Death Note up to Part 2: open to read 1 question<');
    expect(split(html).blocks[1]).toContain('Spoilers for Death Note up to Part 2: open to read 1 question and its answer<');
  });

  it('counts plays as plays, never as fans', async () => {
    for (const [plays, completions] of [[40, 0], [2000, 0], [40, 40], [2000, 40]] as const) {
      // With the answer paragraph the intro is not drawn, so it is read from a slug that has none.
      vi.resetModules();
      const { html } = await page([0, 0], plays, 0, completions, 'no-answer-block');
      expect(html.match(/<p>Test your [^<]*<\/p>/)?.[0] ?? 'no intro').toContain(`${plays.toLocaleString('en-US')} plays so far`);
      expect(html).not.toMatch(/fans have/);
    }
  });

  it('a hard quiz with perfect scores says how many, and asks who is next', async () => {
    vi.doMock('@/lib/db/queries/plays', async (orig) => ({
      ...(await orig<object>()),
      getQuizExtraStats: async () => ({ fastestTimeSeconds: null, perfectScoreCount: 3, passingPlays: 10, totalPlaysWithScore: 2000 }),
    }));
    // A per-question type, 40 completed plays with an average under 60 percent.
    const { html } = await page([0, 0], 2000, 0, 40, 'no-answer-block', 'multiple_choice');
    const intro = html.match(/<p>Test your [^<]*<\/p>/)?.[0] ?? 'no intro';
    expect(intro).toContain('2,000 plays so far (');
    expect(intro).toContain('with 3 perfect scores. Will you be next?');
    vi.doUnmock('@/lib/db/queries/plays');
  });

  it('a quiz with no question above arc 0 has no block and no note', async () => {
    const { html } = await page([0, 0]);
    expect(split(html).blocks).toHaveLength(0);
    expect(html).not.toContain('This quiz can spoil');
    expect(html).toContain('Show the 2 questions in this quiz');
  });
});
