import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { getSourcedTrivia } from '@/lib/trivia/sourced/store';
import { sourcedTriviaAnswer, levelSections } from '@/lib/trivia/sourced/page-model';
import { shownFacts } from '@/lib/trivia/sourced/store';

import { triviaHubAnswer } from './trivia-hub';

import type { Group } from '@/lib/db/types';

// SEO-2B, A6-16 (/trivia: "K-pop trivia questions and answers", a 40 to 60 word answer block with the list's counts, the JSON-LD equal to the
// H1 and the answer) and A7-09 (every sourced trivia page links its hub from the first screen with the anchor "{Group} quiz", the answer block
// staying the JSON-LD description word for word).

vi.mock('@/lib/db/queries/trivia', () => ({
  getTriviaEligibleGroups: async () => [
    { group: { id: 1, name: 'ILLIT', slug: 'illit', display_color: '#000', text_color: '#fff' }, factCount: 19, sourced: true },
    { group: { id: 2, name: 'TWICE', slug: 'twice', display_color: '#000', text_color: '#fff' }, factCount: 9, sourced: false },
  ],
  hasTriviaPage: async () => true,
  TRIVIA_MIN_FACTS: 9,
}));
vi.mock('@/lib/db/queries/group-hub', () => ({ getGroupBlindtestInfo: async () => ({ qualifies: false, songs: 0 }) }));

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const DASHES = /[\u2013\u2014\u2026]/;

function ld(html: string): Array<Record<string, unknown>> {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!) as Record<string, unknown>);
}

describe('/trivia (A6-16)', () => {
  it('the answer block is 40 to 60 words with the two counts and their month; without a list it has no number', () => {
    const t = triviaHubAnswer(36, 6, new Date('2026-12-04T10:00:00Z'));
    expect(t.startsWith('This page lists the K-pop trivia pages of 36 groups as of December 2026. 6 of them are sourced question banks')).toBe(true);
    expect(words(t)).toBeGreaterThanOrEqual(40);
    expect(words(t)).toBeLessThanOrEqual(60);
    expect(t).not.toMatch(DASHES);
    for (const [g, s] of [[6, 6], [6, 0], [1, 1]] as const) {
      const x = triviaHubAnswer(g, s, new Date('2026-12-04T10:00:00Z'));
      expect(words(x), `${g} ${s}`).toBeGreaterThanOrEqual(35);
      expect(words(x), `${g} ${s}`).toBeLessThanOrEqual(60);
      // Never "the other pages" when every page is sourced, never a sourced count when none is.
      if (s >= g) expect(x).not.toMatch(/other pages/);
      if (s === 0) expect(x).not.toMatch(/0 of them/);
    }
    const none = triviaHubAnswer(0, 0, new Date('2026-12-04T10:00:00Z'));
    expect(none).not.toMatch(/\d/);
    expect(words(none)).toBeGreaterThanOrEqual(40);
  });

  it('prints both counts through atLeast, the shared rounding (A6-16, rulebook 4.2, check S2B-ADV-12)', () => {
    const t = triviaHubAnswer(123, 104, new Date('2026-12-04T10:00:00Z'));
    expect(t.startsWith('This page lists the K-pop trivia pages of 120+ groups as of December 2026. 100+ of them are sourced question banks')).toBe(true);
    expect(t).not.toMatch(/\b(123|104)\b/);
  });

  it('the title, the H1 and the description share "K-pop trivia questions and answers"; the JSON-LD is the H1 and the answer block', async () => {
    const mod = await import('@/app/(site)/trivia/page');
    const meta = mod.metadata as { title: string; description: string };
    expect(meta.title).toBe('K-pop Trivia: Questions and Answers by Group');
    expect(`${meta.title} | KpopQuiz`.length).toBeLessThanOrEqual(60);
    expect(meta.description.length).toBeGreaterThanOrEqual(120);
    expect(meta.description.length).toBeLessThanOrEqual(160);
    expect(meta.description.toLowerCase()).toContain('k-pop trivia questions and answers');
    const html = renderToString(await mod.default());
    expect(html).toContain('<h1 class="trivia-hub-title">K-pop trivia questions and answers</h1>');
    const page = ld(html).find((b) => b['@type'] === 'CollectionPage') as { name: string; description: string };
    expect(page.name).toBe('K-pop trivia questions and answers');
    const intro = html.split('<p class="trivia-hub-intro">')[1]!.split('</p>')[0]!.replace(/&#x27;/g, "'");
    expect(page.description).toBe(intro);
    expect(intro).toContain('trivia pages of 2 groups');
    expect(intro).toContain('1 of them is a sourced question bank');
  });
});

describe('a sourced trivia page (A7-09)', () => {
  it('links its hub from the first screen with "{Group} quiz", and the answer block stays the JSON-LD description', async () => {
    const file = getSourcedTrivia('cortis')!;
    const group = { id: 9, name: 'Cortis', slug: 'cortis', fandom_name: 'fan', display_color: '#000', text_color: '#fff', logo_url: null } as unknown as Group;
    const { SourcedTriviaPage } = await import('@/app/(site)/[slug]/sourced-trivia-page');
    const html = renderToString(await SourcedTriviaPage({ group, file }));
    const head = html.split('</header>')[0]!;
    expect(head).toContain('Want to be tested instead? Play the <a href="/cortis-quiz">CORTIS quiz</a>.');
    const answer = sourcedTriviaAnswer('Cortis', levelSections('Cortis', shownFacts(file)), file.reviewed);
    const quiz = ld(html).find((b) => b['@type'] === 'Quiz') as { description: string };
    expect(quiz.description).toBe(answer);
  });
});
