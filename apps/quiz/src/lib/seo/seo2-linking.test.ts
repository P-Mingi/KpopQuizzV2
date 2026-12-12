// SEO-2A point 5 and 7 (audit A7, A3, A6): linking, clusters and low-demand pages. One file for the ids that have no page file test of their own.
//   A7-01 the widened generic title, A7-02 the card anchors, A7-03 the hub link of a /q/ page, A7-05 the demoted variants, A7-06 the quality floor,
//   A7-07 the hub order, A7-08 the CORTIS article link, A3-05 and A6-02 the guess-the-idol cluster, A6-03 the guess-the-song links.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TARGET_CLUSTERS } from './targets';
import { TOP_CLICKS_FROZEN } from './top-clicks-freeze';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), 'utf8');
const docs = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../../../../${rel}`, import.meta.url)), 'utf8');

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('A7-01: the title of a fan quiz that says only what the hub says gets a qualifier', () => {
  it.each([
    ['Katseye', 'KATSEYE', 'katseye', 'eyekon'],
    ['KATSEYE quiz', 'KATSEYE', 'katseye', 'eyekon'],
    ['LNGSHOT quizz', 'LNGSHOT', 'lngshot', null],
    ['Lngshot', 'LNGSHOT', 'lngshot', null],
    ['ILLIT quiz 2', 'ILLIT', 'illit', 'GLLIT'],
    ['illit quiz kpop', 'ILLIT', 'illit', 'GLLIT'],
    ['P1Harmony', 'P1Harmony', 'p1harmony', 'P1ece'],
    ['The COER quiz', 'CORTIS', 'cortis', 'COER'],
    ['EYEKON test', 'KATSEYE', 'katseye', 'EYEKON'],
    ['Stray Kids trivia', 'Stray Kids', 'stray-kids', 'STAY'],
    ['quiz katseye kpop', 'KATSEYE', 'katseye', 'eyekon'],
    ['Katseye test 3', 'KATSEYE', 'katseye', 'eyekon'],
  ])('%s is generic for %s', async (title, name, slug, fandom) => {
    const { isGenericGroupTitle } = await import('./quiz-meta');
    expect(isGenericGroupTitle(title, name, slug, fandom)).toBe(true);
  });

  it.each([
    ['KATSEYE members ranked', 'KATSEYE', 'katseye', 'eyekon'],
    ['Are you a real EYEKON?', 'KATSEYE', 'katseye', 'eyekon'],
    ['BABYMONSTER fan trivia quiz', 'BABYMONSTER', 'babymonster', 'MONSTIEZ'],
    ['Eyekon', 'KATSEYE', 'katseye', 'eyekon'], // a bare fandom name can be a real topic
    ['KATSEYE vs ILLIT quiz', 'KATSEYE', 'katseye', 'eyekon'],
    ['The ultimate CORTIS COER trivia challenge', 'CORTIS', 'cortis', 'COER'],
    ['', 'KATSEYE', 'katseye', 'eyekon'],
  ])('%s is not generic for %s', async (title, name, slug, fandom) => {
    const { isGenericGroupTitle } = await import('./quiz-meta');
    expect(isGenericGroupTitle(title, name, slug, fandom)).toBe(false);
  });

  it('/q/katseye now gets the qualified title the hub does not use; a frozen page keeps the narrow test', async () => {
    const { qualifiedQuizTitle } = await import('./quiz-meta');
    const base = { groupName: 'KATSEYE', groupSlug: 'katseye', fandomName: 'EYEKON', quizType: 'multiple_choice', difficulty: 'medium', prompts: ['Who is the leader?', 'Who is the maknae?', 'Which member is from Brazil?'] };
    expect(qualifiedQuizTitle({ ...base, title: 'Katseye' })).toBe('KATSEYE members quiz');
    expect(qualifiedQuizTitle({ ...base, title: 'Katseye', frozen: true })).toBe('Katseye');
    expect(qualifiedQuizTitle({ ...base, title: 'KATSEYE quiz', frozen: true })).toBe('KATSEYE members quiz');
    expect(qualifiedQuizTitle({ ...base, title: 'KATSEYE members ranked' })).toBe('KATSEYE members ranked');
  });

  it('the quiz page passes the fandom and the frozen flag, so no page of top-clicks-freeze.ts changes', () => {
    const page = read('app/(site)/q/[slug]/page.tsx');
    expect(page).toContain('fandomName: quiz.fandom_name');
    expect(page).toContain('frozen: isQuizHeadFrozen(quiz.slug)');
    expect(TOP_CLICKS_FROZEN.filter((p) => p.startsWith('/q/'))).toEqual(['/q/babymonster-quiz', '/q/illit-quiz', '/q/cortis-quiz']);
  });
});

describe('A7-02: a card says the qualified title, never the bare "{group} quiz" of the hub', () => {
  const card = { groupName: 'KATSEYE', groupSlug: 'katseye', fandomName: 'EYEKON', quizType: 'guess_from_clues', difficulty: 'medium' };

  it('a generic creator title becomes the qualified one on kpopquiz.org', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const { cardAnchorTitle } = await import('./card-title');
    expect(cardAnchorTitle({ ...card, title: 'KATSEYE quiz' })).toBe('KATSEYE guess from clues quiz');
    expect(cardAnchorTitle({ ...card, title: 'Katseye', quizType: 'multiple_choice', difficulty: 'hard' })).toBe('KATSEYE hard trivia quiz');
    expect(cardAnchorTitle({ ...card, title: 'Are you a real EYEKON?' })).toBe('Are you a real EYEKON?');
  });

  it('another site keeps the title it had', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    const { cardAnchorTitle } = await import('./card-title');
    expect(cardAnchorTitle({ ...card, title: 'KATSEYE quiz' })).toBe('KATSEYE quiz');
  });

  it('the quiz card, the hub list, the related list and the legacy related list use it', () => {
    expect(read('components/ux-v1/quiz-card.tsx')).toContain('cardAnchorTitle({');
    expect(read('components/group/ux-v1/hub-quizzes.tsx')).toContain('cardAnchorTitle({');
    expect(read('components/quiz/ux-v1/quiz-page.tsx')).toContain('title={cardAnchorTitle({');
    expect(read('app/(site)/q/[slug]/page.tsx')).toContain('related-quiz-name">{cardAnchorTitle({');
  });

  it('a number that ends the creator title is kept, so two quizzes of one group never share a page title or a card anchor (A7-01-dup)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const { cardAnchorTitle } = await import('./card-title');
    const { qualifiedQuizTitle } = await import('./quiz-meta');
    const { genericTitleNumber } = await import('./generic-title');
    expect(cardAnchorTitle({ ...card, title: 'KATSEYE quiz' })).toBe('KATSEYE guess from clues quiz');
    expect(cardAnchorTitle({ ...card, title: 'KATSEYE quiz 2' })).toBe('KATSEYE guess from clues quiz 2');
    const page = { groupName: 'ILLIT', groupSlug: 'illit', quizType: 'multiple_choice', difficulty: 'medium', prompts: [] as string[] };
    const a = qualifiedQuizTitle({ ...page, title: 'ILLIT quiz' });
    const b = qualifiedQuizTitle({ ...page, title: 'ILLIT quiz 2' });
    expect(b).toBe(`${a} 2`);
    expect(a).not.toBe(b);
    const anchorA = cardAnchorTitle({ title: 'ILLIT quiz', groupName: 'ILLIT', quizType: 'multiple_choice', difficulty: 'medium' });
    const anchorB = cardAnchorTitle({ title: 'ILLIT quiz 2', groupName: 'ILLIT', quizType: 'multiple_choice', difficulty: 'medium' });
    expect(anchorA).not.toBe(anchorB);
    // a number that is part of the name is not a counter
    expect(genericTitleNumber('NCT 127', 'NCT 127', 'nct-127')).toBe('');
    expect(genericTitleNumber('NCT 127 quiz 3', 'NCT 127', 'nct-127')).toBe(' 3');
    expect(genericTitleNumber('Katseye test 3', 'KATSEYE')).toBe(' 3');
  });

  it('the home rows, the hub side lists and the weekly table say the qualified anchor too (A7-02)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const { BestRows, NewRows } = await import('@/components/home/ux-v1/quiz-rows');
    const quiz = {
      id: 'q1', title: 'KATSEYE quiz', slug: 'katseye-quiz', quiz_type: 'true_false', difficulty: 'easy', language: 'en', play_count: 12, total_score_sum: 0, total_completions: 0,
      like_count: 0, created_at: '2026-10-01T00:00:00Z', group_name: 'KATSEYE', group_slug: 'katseye', display_color: '#000', text_color: '#fff', logo_url: null, fandom_name: 'EYEKON',
      creator_username: 'mingi', creator_avatar_url: null, creator_avatar_bg: '#222', creator_avatar_text: '#fff', question_count: 7, cover_image_url: null,
    };
    const best = renderToStaticMarkup(h(BestRows, { quizzes: [quiz as never] }));
    expect(best).toContain('KATSEYE true or false quiz');
    expect(best).not.toContain('>KATSEYE quiz<');
    const fresh = renderToStaticMarkup(h(NewRows, { quizzes: [{ ...quiz, title: 'EYEKON quiz' } as never], now: new Date('2026-10-02T00:00:00Z') }));
    expect(fresh).toContain('KATSEYE true or false quiz');
    expect(fresh).not.toContain('>EYEKON quiz<');
    const hub = read('components/group/ux-v1/hub.tsx');
    expect(hub).toContain('title={cardAnchorOf(q)}');
    expect(hub).toContain('{cardAnchorOf(f.top)}');
    expect(hub).toContain('groupSlug={g.slug} fandomName={g.fandom_name ?? undefined}');
    expect(read('components/group/ux-v1/hub-plus.tsx')).not.toMatch(/\{(?:q|r\.quiz|easiest\.quiz|hardest\.quiz)\.title\}/);
    expect(read('components/group/ux-v1/theme-page.tsx')).not.toContain('title={q.title}');
    expect(read('components/quiz/popular-page.tsx')).toContain('title: cardAnchorOf(r.card)');
  }, 30000);

  it('a hub list shows the qualified anchor for a title that is only the fandom name plus a quiz word', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.doMock('@/components/ux-v1/text-card', () => ({ TextCard: (p: { title: string }) => h('a', null, p.title), TextCardGrid: (p: { children: never }) => h('div', null, p.children) }));
    const src = read('components/group/ux-v1/hub-quizzes.tsx');
    expect(src).toContain('cardAnchorTitle({ title: q.title, groupName, groupSlug, fandomName, quizType');
    const { cardAnchorTitle } = await import('./card-title');
    expect(cardAnchorTitle({ title: 'EYEKON quiz', groupName: 'KATSEYE', groupSlug: 'katseye', fandomName: 'EYEKON', quizType: 'true_false', difficulty: 'easy' })).toBe('KATSEYE true or false quiz');
    expect(cardAnchorTitle({ title: 'EYEKON quiz', groupName: 'KATSEYE', quizType: 'true_false', difficulty: 'easy' })).toBe('EYEKON quiz');
  });

  it('renders the qualified anchor in a server card', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.doMock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
    const { UxQuizCard } = await import('@/components/ux-v1/quiz-card');
    const quiz = {
      id: 'q1', title: 'KATSEYE quiz', slug: 'katseye-quiz', quiz_type: 'true_false', difficulty: 'easy', language: 'en', play_count: 12, total_score_sum: 0, total_completions: 0,
      like_count: 0, created_at: '2026-10-01T00:00:00Z', group_name: 'KATSEYE', group_slug: 'katseye', display_color: '#000', text_color: '#fff', logo_url: null, fandom_name: 'EYEKON',
      creator_username: 'mingi', creator_avatar_url: null, creator_avatar_bg: '#222', creator_avatar_text: '#fff', question_count: 7, cover_image_url: null,
    };
    const html = renderToStaticMarkup(h(UxQuizCard, { quiz: quiz as never }));
    expect(html).toContain('href="/q/katseye-quiz"');
    expect(html).toContain('>KATSEYE true or false quiz<');
    expect(html).not.toContain('>KATSEYE quiz<');
  });
});

describe('A7-03: one in-body link from a /q/ page to its hub, with the hub anchor, right under the intro', () => {
  it('the UX page and the legacy page both carry it, on kpopquiz.org only', () => {
    const ux = read('components/quiz/ux-v1/quiz-page.tsx');
    expect(ux).toContain("const hubLink = SITE_ID === 'kpop'");
    expect(ux).toContain('<p>{p.intro}</p>\n              {hubLink ?');
    expect(ux).toContain('Every {q.groupName} fan quiz in one place: <UxLink href={`/${q.groupSlug}-quiz`}>{q.groupName} quiz</UxLink>.');
    expect(ux).toContain('label: hubLink ? `${q.groupName} quiz`');
    const legacy = read('app/(site)/q/[slug]/page.tsx');
    expect(legacy).toContain('<p className="quiz-about-lead mt-6">{intro}</p>');
    expect(legacy).toContain('Every {quiz.group_name} fan quiz in one place: <Link href={`/${quiz.group_slug}-quiz`}>{quiz.group_name} quiz</Link>.');
  });
});

describe('A7-05: the 39 variant pages with no click in the export of 2026-11-27 are demoted; the others wait for the owner', () => {
  const STEP1_BT = ['2pm', 'akmu', 'apink', 'bigbang', 'blackpink', 'boynextdoor', 'btob', 'day6', 'dreamcatcher', 'fx', 'fifty-fifty', 'fromis-9', 'girls-generation', 'got7', 'heize', 'hwasa', 'ikon', 'ive', 'jeon-somi', 'kep1er', 'loona', 'monsta-x', 'nct-127', 'p1harmony', 'pentagon', 'rose', 'shinee', 'stayc', 'sunmi', 't-ara', 'treasure', 'tws', 'v-bts', 'winner', 'wonder-girls', 'xikers'];
  const STEP2 = {
    'bt-group': ['aespa', 'astro', 'ateez', 'babymonster', 'cortis', 'hearts2hearts', 'illit', 'itzy', 'iu', 'jay-park', 'katseye', 'kickflip', 'le-sserafim', 'nct-wish', 'newjeans', 'nmixx', 'rescene', 'riize', 'stray-kids', 'triples', 'zerobaseone'],
    'name-all': ['bts', 'blackpink', 'stray-kids', 'twice', 'aespa', 'seventeen', 'ive', 'le-sserafim', 'ateez', 'enhypen', 'itzy'],
    'which-member': ['aespa', 'seventeen', 'txt', 'ateez', 'g-i-dle', 'ive', 'le-sserafim', 'nmixx'],
  } as const;

  it('the 36 blind test group pages, exo and shinee of Name them all, stray-kids of Which member are demoted', async () => {
    const { isDemoted, isDemotedPath, demandRobots } = await import('./demand-gate');
    expect(STEP1_BT).toHaveLength(36);
    for (const s of STEP1_BT) {
      expect(isDemoted('bt-group', s), s).toBe(true);
      expect(isDemotedPath(`/blindtest/group-${s}`), s).toBe(true);
    }
    expect(isDemoted('name-all', 'exo')).toBe(true);
    expect(isDemoted('name-all', 'shinee')).toBe(true);
    expect(isDemoted('which-member', 'stray-kids')).toBe(true);
    expect(demandRobots('bt-group', 'blackpink')).toEqual({ robots: { index: false, follow: true } });
  });

  // SEO-3 (owner, 2026-12-09): the owner answered step 2. He keeps 6 pages (blind test babymonster, nct-wish, newjeans; Name them all twice, ive;
  // Which member ateez); the 31 others of step 2 are demoted. The three which-member pages over 300 impressions were never in question.
  it('step 2 (1 or more clicks): the 6 pages the owner keeps and the three which-member pages over 300 impressions stay indexable, the 31 others are demoted', async () => {
    const { isDemoted } = await import('./demand-gate');
    const KEPT: Record<string, readonly string[]> = { 'bt-group': ['babymonster', 'nct-wish', 'newjeans'], 'name-all': ['twice', 'ive'], 'which-member': ['ateez', 'aespa', 'seventeen', 'txt'] };
    let demoted = 0;
    for (const [template, slugs] of Object.entries(STEP2)) {
      for (const s of slugs) {
        const keep = KEPT[template]!.includes(s);
        expect(isDemoted(template as 'bt-group', s), `${template} ${s}`).toBe(!keep);
        if (!keep) demoted += 1;
      }
    }
    expect(demoted).toBe(31);
  });
});

describe('A7-06: the quality floor of the fan quizzes, behind a switch that is off', () => {
  const NOW = new Date('2026-12-01T00:00:00Z');
  const old = '2026-06-01T00:00:00Z';
  const base = { slug: 'fan-quiz', questionCount: 10, createdAt: old, completedPlays: 3, verifiedExplanation: false, team: false };

  it('the thresholds are named constants, the audit proposals', async () => {
    const f = await import('./ugc-quality-floor');
    expect([f.UGC_FLOOR_MIN_QUESTIONS, f.UGC_FLOOR_MIN_AGE_DAYS, f.UGC_FLOOR_MAX_CLICKS, f.UGC_FLOOR_IMPRESSIONS_UNDER, f.UGC_FLOOR_PLAYS_UNDER]).toEqual([5, 90, 0, 10, 25]);
  });

  it('the switch is off unless NET_UGC_FLOOR is exactly 1', async () => {
    const { ugcFloorOn, ugcFloorApplies } = await import('./ugc-quality-floor');
    expect(ugcFloorOn({})).toBe(false);
    expect(ugcFloorOn({ NET_UGC_FLOOR: '0' })).toBe(false);
    expect(ugcFloorOn({ NET_UGC_FLOOR: 'true' })).toBe(false);
    expect(ugcFloorOn({ NET_UGC_FLOOR: '1' })).toBe(true);
    expect(ugcFloorApplies({ ...base, questionCount: 3 }, NOW)).toBe(false);
    vi.stubEnv('NET_UGC_FLOOR', '1');
    expect(ugcFloorApplies({ ...base, questionCount: 3 }, NOW)).toBe(true);
  });

  it('(a) under 5 questions is thin, 5 is not, an unknown count is not read as thin', async () => {
    const { belowUgcFloor } = await import('./ugc-quality-floor');
    expect(belowUgcFloor({ ...base, questionCount: 4 }, NOW, null)).toBe(true);
    expect(belowUgcFloor({ ...base, questionCount: 5 }, NOW, null)).toBe(false);
    expect(belowUgcFloor({ ...base, questionCount: null }, NOW, null)).toBe(false);
  });

  it('(b) needs every condition, and a quiz leaves it with 1 click, 25 plays, an explanation, the Team or its youth', async () => {
    const { belowUgcFloor } = await import('./ugc-quality-floor');
    const zero = { clicks: 0, impressions: 9 };
    expect(belowUgcFloor(base, NOW, zero)).toBe(true);
    expect(belowUgcFloor(base, NOW, { clicks: 1, impressions: 9 })).toBe(false);
    expect(belowUgcFloor(base, NOW, { clicks: 0, impressions: 10 })).toBe(false);
    expect(belowUgcFloor({ ...base, completedPlays: 25 }, NOW, zero)).toBe(false);
    expect(belowUgcFloor({ ...base, verifiedExplanation: true }, NOW, zero)).toBe(false);
    expect(belowUgcFloor({ ...base, team: true }, NOW, zero)).toBe(false);
    expect(belowUgcFloor({ ...base, createdAt: '2026-10-15T00:00:00Z' }, NOW, zero)).toBe(false);
    expect(belowUgcFloor({ ...base, createdAt: 'not a date' }, NOW, zero)).toBe(false);
  });

  it('(b) is dormant while no Search Console export is loaded: an unknown number of clicks is never zero', async () => {
    const { belowUgcFloor, searchStatsOf } = await import('./ugc-quality-floor');
    const { UGC_SEARCH_EXPORT } = await import('./ugc-floor-search');
    expect(UGC_SEARCH_EXPORT).toBeNull();
    expect(searchStatsOf('fan-quiz')).toBeNull();
    expect(belowUgcFloor(base, NOW)).toBe(false);
    // With an export loaded, a URL it lacks has no impression, a URL it lists has its numbers.
    expect(searchStatsOf('fan-quiz', '2026-11-27', {})).toEqual({ clicks: 0, impressions: 0 });
    expect(searchStatsOf('fan-quiz', '2026-11-27', { 'fan-quiz': [2, 40] })).toEqual({ clicks: 2, impressions: 40 });
  });

  it('the page and the sitemap read the same floor, only behind the switch, and never on a frozen page', () => {
    const page = read('app/(site)/q/[slug]/page.tsx');
    expect(page).toContain('ugcFloorOn() && !isQuizHeadFrozen(slug) && belowUgcFloor(await floorInput(quiz, slug))');
    expect(page).toContain('...(underFloor ? { robots: { index: false, follow: true } } : {}),');
    const sitemap = read('app/sitemap.ts');
    expect(sitemap).toContain('const floorTeam = ugcFloorOn() ?');
    expect(sitemap).toContain('.filter((q) => !floored(q)).map(');
    expect(sitemap).toContain('const floored = (q: QuizRow): boolean => ugcFloorOn() && !isTopClicksFrozen(');
    // the kpop page imports a module whose name the anime floor test (quiz-floor.test.ts) does not match
    expect(page).not.toContain("seo/quiz-floor'");
  });

  it('the page and the sitemap count the questions the same way: the questions column wins over question_count (A7-06-count)', async () => {
    const { belowUgcFloor, floorQuestionCount } = await import('./ugc-quality-floor');
    const six = Array.from({ length: 6 }, () => ({}));
    const three = Array.from({ length: 3 }, () => ({}));
    // edited from 3 to 6 questions: the column still says 3, the questions say 6
    expect(floorQuestionCount(six, 3)).toBe(6);
    expect(belowUgcFloor({ ...base, questionCount: floorQuestionCount(six, 3) }, NOW, null)).toBe(false);
    // edited from 6 to 3: the column still says 6, the questions say 3
    expect(belowUgcFloor({ ...base, questionCount: floorQuestionCount(three, 6) }, NOW, null)).toBe(true);
    expect(floorQuestionCount(undefined, 7)).toBe(7);
    expect(floorQuestionCount(undefined, null)).toBeNull();
    expect(read('app/sitemap.ts')).toContain('floorQuestionCount(q.questions, q.question_count)');
    expect(read('app/(site)/q/[slug]/page.tsx')).toContain('floorQuestionCount(quiz.questions, null)');
  });

  it('an unknown explanation read or an unknown Team read never pushes a quiz below the floor by rule (b) (A7-06-failopen)', async () => {
    const { belowUgcFloor } = await import('./ugc-quality-floor');
    const zero = { clicks: 0, impressions: 9 };
    expect(belowUgcFloor(base, NOW, zero)).toBe(true);
    expect(belowUgcFloor({ ...base, verifiedExplanation: null }, NOW, zero)).toBe(false);
    expect(belowUgcFloor({ ...base, team: null }, NOW, zero)).toBe(false);
    // rule (a) needs neither read
    expect(belowUgcFloor({ ...base, questionCount: 4, verifiedExplanation: null, team: null }, NOW, zero)).toBe(true);
  });

  it('the page and the sitemap pass null for a failed read', () => {
    const page = read('app/(site)/q/[slug]/page.tsx');
    expect(page).toContain('verifiedExplanation: explained === unknown ? null : explained !== undefined');
    expect(page).toContain('team: team === null || team.size === 0 ? null :');
    const sitemap = read('app/sitemap.ts');
    expect(sitemap).toContain('verifiedExplanation: explainedFailed ? null : explainedAt.has(q.id)');
    expect(sitemap).toContain('team: floorTeam === null || floorTeam.size === 0 ? null :');
  });
});

describe('A7-06: the list of the pages the floor would touch', () => {
  const PERF = 'Top pages,Clicks,Impressions,CTR,Position\nhttps://kpopquiz.org/q/seen-quiz,3,"120",2.5%,8\nhttps://kpopquiz.org/q/faint-quiz,0,4,0%,30\nhttps://kpopquiz.org/bts-quiz,50,900,5%,5\n';
  const QUIZZES = [
    'slug,n_questions,total_completions,created_at,team,explained',
    'seen-quiz,10,2,2026-05-01T00:00:00Z,false,false',
    'faint-quiz,10,2,2026-05-01T00:00:00Z,false,false',
    'absent-quiz,10,0,2026-05-01T00:00:00Z,false,false',
    'played-quiz,10,30,2026-05-01T00:00:00Z,false,false',
    'team-quiz,10,0,2026-05-01T00:00:00Z,true,false',
    'explained-quiz,10,0,2026-05-01T00:00:00Z,false,true',
    'young-quiz,10,0,2026-11-20T00:00:00Z,false,false',
    'thin-quiz,3,0,2026-11-20T00:00:00Z,false,false',
  ].join('\n');

  it('lists the thin quizzes and the old unseen ones, nothing else', async () => {
    const { floorList, floorListText, searchDataBody } = await import('./ugc-floor-list');
    const { rows, total } = floorList(QUIZZES, PERF, new Date('2026-12-01T00:00:00Z'));
    expect(total).toBe(8);
    expect(rows.map((r) => r.slug)).toEqual(['faint-quiz', 'absent-quiz', 'thin-quiz']);
    expect(floorListText(QUIZZES, PERF, new Date('2026-12-01T00:00:00Z'))).toContain('# 3 of 8 published quizzes would be noindex,follow and leave the sitemap');
    expect(searchDataBody(PERF, '2026-11-27')).toBe("export const UGC_SEARCH_EXPORT: string | null = '2026-11-27';\n\nexport const UGC_SEARCH_90D: Readonly<Record<string, readonly [number, number]>> = {\n  'faint-quiz': [0, 4],\n  'seen-quiz': [3, 120],\n};\n");
  });
});

describe('A7-07: the hubs with demand are one click from the home', () => {
  it('LIVE_HUB_ORDER is the order of the 90 day impressions, every old hub kept, and the pills list is the same', async () => {
    const { LIVE_HUB_ORDER } = await import('@/lib/ux-v1/p1/hubs');
    expect([...LIVE_HUB_ORDER].slice(0, 9)).toEqual(['general-kpop', 'illit', 'cortis', 'stray-kids', 'bts', 'babymonster', 'seventeen', 'newjeans', 'ateez']);
    for (const s of ['lngshot', 'katseye', 'hearts2hearts', 'tuide', 'red-velvet', 'bigbang', 'loona', 'tws', 'kickflip']) expect(LIVE_HUB_ORDER, s).toContain(s);
    for (const s of ['general-kpop', 'bts', 'blackpink', 'cortis', 'illit', 'stray-kids', 'twice', 'aespa', 'seventeen', 'newjeans', 'babymonster', 'exo', 'ive', 'enhypen', 'txt', 'le-sserafim', 'itzy']) expect(LIVE_HUB_ORDER, s).toContain(s);
    expect(new Set(LIVE_HUB_ORDER).size).toBe(LIVE_HUB_ORDER.length);
  });

  it('the footer row starts with ILLIT and CORTIS and links ATEEZ', () => {
    const footer = read('components/layout/ux-v1/ux-footer.tsx');
    const block = /const TOP_GROUPS[^=]*= \[([\s\S]*?)\];/.exec(footer)?.[1] ?? '';
    const slugs = [...block.matchAll(/slug: '([a-z0-9-]+)'/g)].map((m) => m[1]);
    expect(slugs).toEqual(['illit', 'cortis', 'stray-kids', 'bts', 'babymonster', 'seventeen', 'ateez', 'newjeans']);
  });
});

describe('A7-08: the CORTIS article is linked from the CORTIS pages', () => {
  it('the CORTIS hub and its quizzes list the article, with the general article after it', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const { getGroupArticleLinks } = await import('@/lib/articles/group-links');
    expect(getGroupArticleLinks('cortis').map((l) => l.slug)).toEqual(['who-is-cortis', 'kpop-generations-explained']);
    expect(getGroupArticleLinks('cortis')[0]!.label).toBe('Who is CORTIS');
  });
});

describe('A3-05, A6-02: one owner per intent for the guess-the-idol theme', () => {
  it('TARGETS has the article for "by picture, by face, who is this idol" and the quiz page for "guess the kpop idol", and the two are different URLs', () => {
    const md = docs('docs/seo/TARGETS.md');
    const row = (cluster: string): string => md.split('\n').find((l) => l.startsWith(`| ${cluster} |`)) ?? '';
    const article = row('guess the kpop idol by picture');
    const quiz = row('guess the kpop idol');
    expect(article).toContain('| /articles/guess-the-kpop-idol-guide |');
    expect(article).toContain('guess the kpop idol by picture, guess the kpop idol by face, who is this idol');
    expect(quiz).toContain('| /guess-the-kpop-idol |');
    expect(quiz).toContain('guess the kpop idol quiz, guess the idol quiz, guess the kpop idol');
    expect(quiz).toContain('bunnyverse.org/kpopdle owns');
    expect(TARGET_CLUSTERS.find((t) => t.url === '/articles/guess-the-kpop-idol-guide')?.status).toBe('live');
    expect(TARGET_CLUSTERS.find((t) => t.url === '/guess-the-kpop-idol')?.status).toBe('live');
  });

  it('the two intents differ in targets.ts too: only the article one mentions a photo (llms.txt prints it)', () => {
    const article = TARGET_CLUSTERS.find((t) => t.url === '/articles/guess-the-kpop-idol-guide')!;
    const quiz = TARGET_CLUSTERS.find((t) => t.url === '/guess-the-kpop-idol')!;
    expect(article.intent).not.toBe(quiz.intent);
    expect(article.intent).toMatch(/photo/);
    expect(quiz.intent).not.toMatch(/photo|picture|face/);
    expect(quiz.intent).toContain('clue quizzes');
    const row = docs('docs/seo/TARGETS.md').split('\n').find((l) => l.startsWith('| kpop idol quiz |')) ?? '';
    expect(row).toContain('belongs to /articles/guess-the-kpop-idol-guide');
    expect(row).not.toContain('...');
  });

  it('the article carries one line above its first H2 with the quiz link and, while the hub serves Kpopdle, the one followed Kpopdle link', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    vi.doMock('@/lib/passerelles/open', () => ({ hubGameOpen: () => true }));
    const open = renderToStaticMarkup(h((await import('@/lib/articles/content/guess-the-kpop-idol-guide')).ArticleBody));
    const head = open.slice(0, open.indexOf('<h2'));
    expect(head).toContain('Want to play now? Try the <a href="/guess-the-kpop-idol">Guess the K-pop idol quiz</a>, or <a href="https://bunnyverse.org/kpopdle">Kpopdle</a>, the daily idol game on our sister site Bunnyverse.');
    expect(open.match(/bunnyverse\.org\/kpopdle/g)).toHaveLength(1);
    vi.resetModules();
    vi.doMock('@/lib/passerelles/open', () => ({ hubGameOpen: () => false }));
    const shut = renderToStaticMarkup(h((await import('@/lib/articles/content/guess-the-kpop-idol-guide')).ArticleBody));
    expect(shut).toContain('Want to play now? Try the <a href="/guess-the-kpop-idol">Guess the K-pop idol quiz</a>.');
    expect(shut).not.toContain('bunnyverse.org');
  });

  it('the article head is untouched: it is a frozen page', async () => {
    expect(TOP_CLICKS_FROZEN).toContain('/articles/guess-the-kpop-idol-guide');
    const { ARTICLES } = await import('@/lib/articles/registry');
    const a = ARTICLES.find((x) => x.slug === 'guess-the-kpop-idol-guide')!;
    expect(a.title).toBe('Guess the K-pop Idol: The Visual Quiz Guide');
  });
});

describe('A6-03: the landing that owns "guess the kpop song" is linked in context, with its own anchor', () => {
  it('the blindtest hub lead, the home band and every group blindtest page link it; no anchor reads like the /blindtest title', () => {
    const hub = read('components/blindtest/ux-v1/hub.tsx');
    expect(hub).toContain('Guess the song or the artist from a clip. Just want the song game? <Link href="/guess-the-kpop-song">Guess the K-pop song</Link>.</p>');
    expect(read('components/home/ux-v1/blindtest-band.tsx')).toContain('{isUxV12() ? <UxLink href="/guess-the-kpop-song" icon="arrow">Guess the K-pop song</UxLink> : null}');
    const group = read('components/blindtest/ux-v1/group-page.tsx');
    expect(group).toContain('<Link href="/guess-the-kpop-song">Guess the K-pop song</Link>');
    // the anime route renders the same component: the K-pop anchor and its URL are for kpopquiz.org only (A6-03-site)
    expect(group).toContain("{SITE_ID === 'kpop' ? <p className=\"g3-lead\">More songs to guess:");
  });

  it('TARGETS keeps the owner split of 9 November and names the three places', () => {
    const row = docs('docs/seo/TARGETS.md').split('\n').find((l) => l.startsWith('| guess the kpop song |')) ?? '';
    expect(row).toContain('| /guess-the-kpop-song |');
    expect(row).toContain('/blindtest (first paragraph)');
    expect(row).toContain('every /blindtest/group-{slug} page');
  });
});

describe('writing', () => {
  it('no dash character or ellipsis character in the files of this lot', () => {
    for (const rel of ['lib/seo/generic-title.ts', 'lib/seo/card-title.ts', 'lib/seo/ugc-quality-floor.ts', 'lib/seo/ugc-floor-search.ts', 'lib/seo/ugc-floor-list.ts', 'lib/seo/ugc-floor-list.cli.ts', 'lib/seo/demand-gate.ts', 'lib/seo/seo2-linking.test.ts']) {
      expect(read(rel), rel).not.toMatch(/[\u2013\u2014\u2026]/);
    }
    expect(docs('docs/seo/TARGETS.md')).not.toMatch(/[\u2013\u2014\u2026]/);
  });
});
