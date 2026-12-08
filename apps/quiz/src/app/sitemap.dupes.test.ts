// SEO-2 R1-G5 (check:metadata-dupes; rulebook 2.3, one unique title per indexable URL). The widened generic-title test of A7-01 can give two
// un-numbered generic creator titles of one group ("Katseye", "KATSEYE quiz", "Katseye trivia") the same shown title; with the same question count
// they render the same <title>. The duplicate-title guard of the sitemap keys on the <title> the page renders (lib/seo/rendered-quiz-title.ts), so
// only one of them is advertised, as it already did for two equal raw titles. Fixtures use invented handles only.
import { afterEach, describe, expect, it, vi } from 'vitest';

const MEMBERS = Array.from({ length: 6 }, (_, i) => ({ question: `Which member of KATSEYE is number ${i + 1} in the line-up?` }));

const QUIZZES = [
  // Three un-numbered generic titles, the same format, difficulty and questions: one <title> between them.
  { id: 'a', slug: 'katseye', title: 'Katseye', play_count: 50, like_count: 1 },
  { id: 'b', slug: 'katseye-quiz', title: 'KATSEYE quiz', play_count: 80, like_count: 1 },
  { id: 'c', slug: 'katseye-trivia', title: 'Katseye trivia', play_count: 20, like_count: 1 },
  // A numbered one keeps its number: its own title.
  { id: 'd', slug: 'katseye-quiz-2', title: 'KATSEYE quiz 2', play_count: 10, like_count: 1 },
  // A specific title: its own.
  { id: 'e', slug: 'katseye-debut-era', title: 'KATSEYE debut era', play_count: 5, like_count: 1 },
].map((q, i) => ({
  ...q, created_at: `2026-10-0${i + 1}T00:00:00Z`, group_id: 1, questions: MEMBERS, quiz_type: 'multiple_choice', difficulty: 'medium',
  question_count: 6, total_completions: 3, creator_id: null,
}));
// A frozen page (top-clicks-freeze.ts: /q/illit-quiz, the narrow 'ILLIT quiz') and a fan quiz 'Illit', more played, whose widened shown title
// renders the same <title>: the frozen page keeps its sitemap entry (nothing of a frozen page moves in SEO-2A).
const ILLIT_PROMPTS = Array.from({ length: 6 }, (_, i) => ({ question: `Which member of ILLIT is number ${i + 1} in the line-up?` }));
const ILLIT = [
  { id: 'f', slug: 'illit-quiz', title: 'ILLIT quiz', play_count: 10, like_count: 0 },
  { id: 'g', slug: 'illit-fan-made', title: 'Illit', play_count: 900, like_count: 9 },
].map((q) => ({ ...q, created_at: '2026-10-09T00:00:00Z', group_id: 2, questions: ILLIT_PROMPTS, quiz_type: 'multiple_choice', difficulty: 'medium', question_count: 6, total_completions: 3, creator_id: null }));

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const record = async (input: unknown, init?: { method?: string }): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as { url: string }).url;
    const table = new URL(href).pathname.split('/').pop();
    const rows = table === 'quizzes' ? [...QUIZZES, ...ILLIT] : table === 'groups' ? [{ id: 1, slug: 'katseye', name: 'KATSEYE', fandom_name: 'EYEKON' }, { id: 2, slug: 'illit', name: 'ILLIT', fandom_name: 'GLLIT' }] : [];
    const range = `0-${Math.max(rows.length - 1, 0)}/${rows.length}`;
    if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': range } });
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json', 'content-range': range } });
  };
  const client = createClient('http://127.0.0.1:9', 'o1-fake-anon-key', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: record as unknown as typeof fetch } });
  return { createPublicReadClient: () => client, createServiceRoleClient: () => client, createServerClient: async () => client };
});

afterEach(() => { vi.resetModules(); });

async function quizUrls(): Promise<string[]> {
  vi.resetModules();
  const { default: sitemap } = await import('./sitemap');
  return (await sitemap()).map((e) => e.url).filter((u) => u.startsWith('https://kpopquiz.org/q/')).sort();
}

describe('R1-G5: the duplicate-title guard of the sitemap keys on the rendered <title>', () => {
  it('the three un-numbered generic titles render one <title>; the numbered and the specific titles render their own', async () => {
    const { renderedQuizTitle } = await import('@/lib/seo/rendered-quiz-title');
    const g = { id: 1, slug: 'katseye', name: 'KATSEYE', fandom_name: 'EYEKON' };
    const titles = QUIZZES.map((q) => renderedQuizTitle(q, g));
    expect(titles[0]).toBe(titles[1]);
    expect(titles[1]).toBe(titles[2]);
    expect(new Set(titles).size).toBe(3);
    // Without its group row the key is the raw title and the count, as before.
    expect(renderedQuizTitle(QUIZZES[0]!, undefined)).toBe('Katseye\u00006');
  });

  it('the sitemap lists one of the three (the most played), and both distinct pages; a frozen page keeps its entry over a more played twin', async () => {
    const { renderedQuizTitle } = await import('@/lib/seo/rendered-quiz-title');
    const ilg = { id: 2, slug: 'illit', name: 'ILLIT', fandom_name: 'GLLIT' };
    expect(renderedQuizTitle(ILLIT[0]!, ilg)).toBe(renderedQuizTitle(ILLIT[1]!, ilg));
    expect(await quizUrls()).toEqual([
      'https://kpopquiz.org/q/illit-quiz',
      'https://kpopquiz.org/q/katseye-debut-era',
      'https://kpopquiz.org/q/katseye-quiz',
      'https://kpopquiz.org/q/katseye-quiz-2',
    ]);
  });
});
