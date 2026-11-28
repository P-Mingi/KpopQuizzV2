import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { blindtestMeta, quizzesIndexMeta } from './index-pages-meta';
import { freshGroupHubMeta, groupHubHead, legacyBlindtestHead, legacyQuizzesMeta, type HubHeadGroup } from './frozen-heads';
import { quizSeoTitle, quizTitle } from './quiz-meta';
import { quizPageTitle } from './quiz-title-overrides';
import { LIFTED_2026_11_27, TOP_CLICKS_FROZEN, isTopClicksFrozen } from './top-clicks-freeze';

// Audit 04 section 2.4: the 20 pages with the most clicks keep main's head. The expected strings below are written out from main
// (4d865c7, group-quiz-page.tsx, quizzes/page.tsx, blindtest/page.tsx), not computed by the code under test.
// SEO-2B (owner's decision of 2026-11-27, the SEO-2 prompt; merged from 3 December 2026): the hubs A4 and A1 retitle leave the list (A4-02, A4-03, A4-05,
// A4-06, A4-07, A4-09, A4-14, A1-04, A1-06); their heads are pinned in hub-heads.test.ts and group-meta.test.ts. The hubs still frozen keep main's wording,
// with the published count of the hub body (the S5 follow-up of requests/SEO2.md).
const TOP_20 = [
  '/', '/illit-quiz', '/cortis-quiz', '/blindtest', '/seventeen-quiz', '/stray-kids-quiz', '/articles/guess-the-kpop-idol-guide', '/bts-quiz', '/q/babymonster-quiz',
  '/cortis-trivia', '/babymonster-quiz', '/aespa-quiz', '/newjeans-quiz', '/q/illit-quiz', '/quizzes', '/ateez-quiz', '/twice-quiz', '/ive-quiz', '/enhypen-quiz', '/q/cortis-quiz',
];

const hub = (slug: string, name: string, fandom: string | null, n: number): HubHeadGroup => ({ slug, name, fandom_name: fandom, quiz_count: n });
const head = (g: HubHeadGroup, levels = 3) => groupHubHead(g, false, 'topics', freshGroupHubMeta({ name: g.name, fandomName: g.fandom_name, quizCount: g.quiz_count, levels }));

describe('the list', () => {
  it('holds the top 20 unique paths, frozen or lifted on a dated owner decision, no count, no dash', () => {
    expect([...TOP_CLICKS_FROZEN, ...LIFTED_2026_11_27].sort()).toEqual([...TOP_20].sort());
    expect(new Set([...TOP_CLICKS_FROZEN, ...LIFTED_2026_11_27]).size).toBe(20);
    for (const p of LIFTED_2026_11_27) expect(isTopClicksFrozen(p), p).toBe(false);
    const src = readFileSync(fileURLToPath(new URL('./top-clicks-freeze.ts', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/[\u2013\u2014]/);
    expect(src).toContain('Search Console export of 2026-11-09');
    expect(src).toContain("owner's decision of 2026-11-27");
    expect(src).toContain('3 December 2026');
    expect(src).not.toMatch(/\b\d{3,}\b.*clicks|clicks.*\b\d{3,}\b/i);
  });
});

describe('group hubs: a frozen hub equals main', () => {
  const cases: Array<[HubHeadGroup, string, string]> = [
    [hub('babymonster', 'BABYMONSTER', 'MONSTIEZ', 15), 'BABYMONSTER Quiz: Free Tests for the YG Rookies', "Play 15 free BABYMONSTER quizzes made by fans. Test your knowledge of BABYMONSTER's members, songs, and eras. Start now, no sign-up."],
    [hub('newjeans', 'NewJeans', 'Bunnies', 14), 'NewJeans Quiz: 14 Free Fan-Made Tests', "Play 14 free NewJeans quizzes made by fans. Test your knowledge of NewJeans's members, songs, eras, and history, then prove you are a real Bunnies."],
    [hub('ateez', 'ATEEZ', 'ATINY', 18), 'ATEEZ Quiz: 18 Free Fan-Made Tests', "Play 18 free ATEEZ quizzes made by fans. Test your knowledge of ATEEZ's members, songs, eras, and history, then prove you are a real ATINY."],
    [hub('ive', 'IVE', 'DIVE', 11), 'IVE Quiz: 11 Free Fan-Made Tests', "Play 11 free IVE quizzes made by fans. Test your knowledge of IVE's members, songs, eras, and history, then prove you are a real DIVE."],
  ];
  for (const [g, title, description] of cases) {
    it(`/${g.slug}-quiz`, () => {
      expect(isTopClicksFrozen(`/${g.slug}-quiz`)).toBe(true);
      expect(head(g)).toEqual({ title, description });
      // At several level counts the frozen head does not move.
      expect(head(g, 1)).toEqual(head(g, 4));
    });
  }
  it('a frozen hub prints its count through the shared atLeast helper (rulebook 4.2)', () => {
    expect(head(hub('newjeans', 'NewJeans', 'Bunnies', 457)).title).toBe('NewJeans Quiz: 450+ Free Fan-Made Tests');
    expect(head(hub('newjeans', 'NewJeans', 'Bunnies', 457)).description).toContain('Play 450+ free NewJeans quizzes');
  });
  it('the hubs lifted on 2026-11-27 get the audit 04 builder or the head of hub-heads.ts, never a "(2026)" or a typed member count', () => {
    for (const [slug, name, fandom] of [['illit', 'ILLIT', 'GLLIT'], ['seventeen', 'SEVENTEEN', 'CARAT'], ['aespa', 'aespa', 'MY'], ['twice', 'TWICE', 'ONCE'], ['stray-kids', 'Stray Kids', 'STAY'], ['enhypen', 'ENHYPEN', 'ENGENE']] as const) {
      expect(isTopClicksFrozen(`/${slug}-quiz`), slug).toBe(false);
      const h = head(hub(slug, name, fandom, 20));
      expect(h).toEqual(freshGroupHubMeta({ name, fandomName: fandom, quizCount: 20, levels: 3 }));
      expect(`${h.title} ${h.description}`).not.toMatch(/\(2026\)|All \d+|\d+ Members/);
    }
  });
  it('a hub that is not frozen keeps the audit 04 output', () => {
    const g = hub('blackpink', 'BLACKPINK', 'BLINK', 20);
    expect(isTopClicksFrozen('/blackpink-quiz')).toBe(false);
    expect(head(g)).toEqual(freshGroupHubMeta({ name: 'BLACKPINK', fandomName: 'BLINK', quizCount: 20, levels: 3 }));
    expect(head(g).title).toBe('BLACKPINK Quiz: 20 Free Tests, Easy to Hard');
  });
  it('lifting a line gives the audit 04 output for that page only', () => {
    const i = TOP_CLICKS_FROZEN.indexOf('/newjeans-quiz');
    const mutable = TOP_CLICKS_FROZEN as string[];
    mutable.splice(i, 1);
    try {
      const g = hub('newjeans', 'NewJeans', 'Bunnies', 14);
      expect(head(g)).toEqual(freshGroupHubMeta({ name: 'NewJeans', fandomName: 'Bunnies', quizCount: 14, levels: 3 }));
      expect(head(g).title).not.toContain('Fan-Made');
      expect(head(hub('babymonster', 'BABYMONSTER', 'MONSTIEZ', 15)).title).toBe('BABYMONSTER Quiz: Free Tests for the YG Rookies');
    } finally {
      mutable.splice(i, 0, '/newjeans-quiz');
    }
    expect(head(hub('newjeans', 'NewJeans', 'Bunnies', 14)).title).toBe('NewJeans Quiz: 14 Free Fan-Made Tests');
  });
});

describe('/quizzes and /blindtest', () => {
  it('/quizzes: lifted on 2026-11-27 (A4-11), it gets the audit 04 browse head; main\'s builder stays for a page put back on the list', () => {
    expect(isTopClicksFrozen('/quizzes')).toBe(false);
    expect(LIFTED_2026_11_27).toContain('/quizzes');
    expect(quizzesIndexMeta('620+')).toEqual({
      title: 'Browse 620+ K-pop Quizzes by Group and Level',
      description: 'Find your next K-pop quiz: filter 620+ free fan-made quizzes by group, type and level, then sort by trending, newest or most played. No sign-up needed.',
    });
    expect(quizzesIndexMeta(null).title).toBe('Browse K-pop Quizzes by Group and Level');
    expect(legacyQuizzesMeta('450+ ')).toEqual({
      title: 'K-pop Quizzes: 450+ Free Fan-Made Tests',
      description: 'Browse 450+ free K-pop quizzes made by fans. Filter by group or type, sort by trending, newest, or most played, and test your bias knowledge now.',
    });
    expect(legacyQuizzesMeta('').title).toBe('K-pop Quizzes: Free Fan-Made Tests');
    expect(quizzesIndexMeta('450+').title).toBe('Browse 450+ K-pop Quizzes by Group and Level');
  });
  it('/blindtest frozen head equals main: title, description, Open Graph', () => {
    expect(isTopClicksFrozen('/blindtest')).toBe(true);
    const h = legacyBlindtestHead('300+ songs across 40+ groups');
    expect(h.title).toBe('K-pop Blind Test - Guess the Song from a Clip');
    expect(h.description).toBe('Play the free K-pop blind test: hear a 10-second clip and guess the song. 300+ songs across 40+ groups, from every generation. No sign-up.');
    expect(h.ogTitle).toBe('K-pop Blind Test - Guess the Song from a Clip');
    expect(h.ogDescription).toBe('Listen to a 10-second clip and guess the K-pop song. 300+ songs across 40+ groups, every generation.');
    expect(blindtestMeta({ songs: '300+', groups: '40+' }).title).toBe('K-pop Blind Test: 300+ Songs from 40+ Groups');
  });
});

describe('/q/ pages', () => {
  const group = { name: 'ILLIT', slug: 'illit' };
  it('a frozen /q/ page keeps main\'s title wording (quizTitle)', () => {
    for (const slug of ['babymonster-quiz', 'illit-quiz', 'cortis-quiz']) {
      expect(isTopClicksFrozen(`/q/${slug}`)).toBe(true);
      expect(quizPageTitle(slug, 'are u a real GLLIT?!!', 3, group)).toBe(quizTitle('are u a real GLLIT?!!', 3));
    }
  });
  it('another /q/ page and a lifted one get the audit 04 title', () => {
    expect(quizPageTitle('other', 'are u a real GLLIT?!!', 3, group)).toBe(quizSeoTitle('are u a real GLLIT?!!', 3, group));
    const mutable = TOP_CLICKS_FROZEN as string[];
    const i = mutable.indexOf('/q/illit-quiz');
    mutable.splice(i, 1);
    try {
      expect(quizPageTitle('illit-quiz', 'are u a real GLLIT?!!', 3, group)).toBe(quizSeoTitle('are u a real GLLIT?!!', 3, group));
    } finally {
      mutable.splice(i, 0, '/q/illit-quiz');
    }
  });
  it('the corrections go through on a frozen page: the description and the author do not read the list', () => {
    const src = readFileSync(fileURLToPath(new URL('../../app/(site)/q/[slug]/page.tsx', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/isTopClicksFrozen|TOP_CLICKS_FROZEN/);
    expect(src).toContain('quizAuthorJsonLd(');
    expect(src).toContain('quizPageTitle(');
  });
});

describe('the templates are wired to the list', () => {
  const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
  it('group hub, /quizzes and /blindtest ask the list', () => {
    expect(read('../../app/(site)/[slug]/group-quiz-page.tsx')).toContain('groupHubHead(');
    expect(read('../../app/(site)/quizzes/page.tsx')).toContain("isTopClicksFrozen('/quizzes')");
    expect(read('../../app/(site)/blindtest/page.tsx')).toContain("isTopClicksFrozen('/blindtest')");
  });
  it('every frozen path is either served by a wired template or by a page audit 04 does not change', () => {
    const wired = (p: string): boolean => /-quiz$/.test(p) || p.startsWith('/q/') || p === '/quizzes' || p === '/blindtest';
    const untouched = TOP_CLICKS_FROZEN.filter((p) => !wired(p));
    expect(untouched).toEqual(['/articles/guess-the-kpop-idol-guide', '/cortis-trivia']);
    // The home left the list on 2026-11-27 (A4-13): its description changed, its title did not (lib/seo/home-head.test.ts).
    expect(LIFTED_2026_11_27).toContain('/');
  });
});
