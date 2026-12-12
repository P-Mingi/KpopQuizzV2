// INSTA-1 lane D: the weekly plan (pure) and the pools it draws from. Invented idols, groups, facts and ideas; no birth date anywhere.
import { describe, expect, it } from 'vitest';

import { seedSlots, testDb } from '../publish/testkit';

import { kpopdleRefusal, nextWeekStart, planWeek } from './plan';
import { optionsFor, poolFromSourcedFile, shapeOf, sourcedPools, teamPool } from './quiz-pool';

import type { InstaIdeaRow } from '../rows';
import type { PlanInput } from './plan';
import type { BirthdayEntry, KpopdleDay, QuizCandidate, QuizPool } from './types';

const NOW = new Date('2026-12-13T18:00:00Z'); // a Sunday: the plan is the week of Monday 2026-12-14
const slots = seedSlots(testDb());
const hints = { generation: '4th Gen', debutYear: 2021, agency: 'Invented Records', position: 'Main Vocalist', groupSize: 5 };
const day = (date: string, over: Partial<KpopdleDay> = {}): KpopdleDay => ({ date, gameNo: 100, hints, adult: true, ...over });
const WEEK = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];

const cand = (i: number, group: string): QuizCandidate => ({ text: `Invented question ${group} ${i}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], answer: 'Alpha', source: 'Wikipedia, Billboard' });
const pool = (slug: string, n = 8): QuizPool => ({ origin: { kind: 'trivia', id: slug }, groupSlug: slug, groupName: slug.toUpperCase(), candidates: Array.from({ length: n }, (_, i) => cand(i, slug)) });
const idea = (id: number, title = 'Invented source headline number one'): InstaIdeaRow => ({ id, source: 'yg_life_rss', source_title: title, source_url: `https://yg.invalid/a/${id}`, source_date: '2026-12-10', status: 'accepted', post_id: null, created_at: '2026-12-10T00:00:00Z' });
const bd = (idolId: number, groupSlug: string, onDate: string, month = 12, d = 14): BirthdayEntry => ({ idolId, idolName: `Idol ${idolId}`, groupSlug, groupName: groupSlug.toUpperCase(), month, day: d, onDate });

const base = (over: Partial<PlanInput> = {}): PlanInput => ({
  now: NOW, slots, settings: { caps: { feed_per_day: 2, story_per_day: 5, min_gap_hours: 3 }, birthday_template: 'bday-2' },
  quizPools: [pool('aaa'), pool('bbb'), pool('ccc')], kpopdle: new Map(WEEK.map((d) => [d, day(d)])), birthdays: [], topGroups: ['aaa', 'bbb'],
  debates: Array.from({ length: 8 }, (_, i) => ({ id: String(i), question: `Debate ${i}?`, a: `A${i}`, b: `B${i}` })), ideas: [idea(1), idea(2)], history: [], ...over,
});
const types = (p: ReturnType<typeof planWeek>, t: string, fmt?: string) => p.posts.filter((x) => x.post.post_type === t && (!fmt || x.post.format === fmt));

describe('the week', () => {
  it('a Sunday run fills the Monday after; a Monday run fills the Monday of the week after', () => {
    expect(nextWeekStart(new Date('2026-12-13T18:00:00Z')).toISOString()).toBe('2026-12-14T00:00:00.000Z');
    expect(nextWeekStart(new Date('2026-12-14T08:00:00Z')).toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(nextWeekStart(new Date('2026-12-16T08:00:00Z')).toISOString()).toBe('2026-12-21T00:00:00.000Z');
  });

  it('follows the default calendar: 3 quizzes (Tue, Thu, Sun), Kpopdle on Wednesday, articles and explainer from ideas, a Story hint and a debate every day', () => {
    const p = planWeek(base());
    expect(types(p, 'quiz').map((x) => x.post.scheduled_at?.slice(0, 10))).toEqual(['2026-12-15', '2026-12-17', '2026-12-20']);
    expect(types(p, 'kpopdle', 'single').map((x) => x.post.scheduled_at)).toEqual(['2026-12-16T12:00:00.000Z']);
    expect(types(p, 'kpopdle', 'story')).toHaveLength(7);
    expect(types(p, 'debate')).toHaveLength(7);
    expect(types(p, 'article').map((x) => x.post.scheduled_at?.slice(0, 10))).toEqual(['2026-12-14']);
    expect(types(p, 'explainer').map((x) => x.post.scheduled_at?.slice(0, 10))).toEqual(['2026-12-18']);
    expect(p.skipped.no_accepted_idea).toBe(1);
    for (const x of p.posts) {
      expect(x.post.status).toBe('draft');
      expect(x.post.caption).toBe('');
      expect(Date.parse(x.post.scheduled_at as string)).toBeGreaterThanOrEqual(Date.parse(p.weekStart));
      expect(Date.parse(x.post.scheduled_at as string)).toBeLessThan(Date.parse(p.weekEnd));
    }
    expect(new Set(p.posts.map((x) => x.post.dedupe_key)).size).toBe(p.posts.length);
  });

  it('the same input gives the same plan', () => { expect(planWeek(base())).toEqual(planWeek(base())); });
});

describe('quiz drafts', () => {
  it('5 questions each with its source, no share of players, no question used twice, groups rotate, colours rotate', () => {
    const p = planWeek(base());
    const quizzes = types(p, 'quiz').map((x) => x.post.payload as never as { questions: Array<{ text: string; options: string[]; source: string }>; answers: Array<{ source: string; playerPercent: number | null; answer: string }>; groupSlug: string; color: string; hubPath: string; coverTitle: string });
    expect(quizzes).toHaveLength(3);
    expect(quizzes.map((q) => q.groupSlug)).toEqual(['aaa', 'bbb', 'ccc']);
    expect(quizzes.map((q) => q.color)).toEqual(['pink', 'violet', 'teal']);
    const all = quizzes.flatMap((q) => q.questions.map((x) => x.text));
    expect(new Set(all).size).toBe(all.length);
    for (const q of quizzes) {
      expect(q.questions).toHaveLength(5);
      expect(q.answers).toHaveLength(5);
      for (const a of q.answers) { expect(a.source.length).toBeGreaterThan(0); expect(a.playerPercent).toBeNull(); }
      for (const x of q.questions) { expect(x.source).toMatch(/^Source: /); expect(x.options.length).toBeGreaterThanOrEqual(2); }
      q.questions.forEach((x, i) => expect(x.options).toContain(q.answers[i]!.answer));
      expect(q.hubPath).toBe(`kpopquiz.org/${q.groupSlug}-quiz`);
      expect(q.coverTitle).toBe(`ONLY TRUE ${q.groupSlug.toUpperCase()} FANS`);
    }
    expect(new Set(quizzes.flatMap((q) => q.questions.map((x) => x.options.indexOf(q.answers[0]!.answer)))).size).toBeGreaterThan(1);
  });

  it('a question already in the queue is not used again; with no fresh facts the quiz slot stays empty', () => {
    const used = pool('aaa', 8);
    const history = [{ post_type: 'quiz' as const, status: 'rejected' as const, created_at: '2026-12-01', payload: { type: 'quiz', groupSlug: 'aaa', questions: used.candidates.map((c) => ({ text: c.text })) } as never }];
    const p = planWeek(base({ quizPools: [used], history }));
    expect(types(p, 'quiz')).toHaveLength(0);
    expect(p.skipped.quiz_no_fresh_facts).toBe(3);
  });

  it('a Team quiz pool and a sourced pool are both drawn, each answer keeps its source', () => {
    const team = teamPool({ id: 'q1', title: 'Invented Team Quiz', group: { slug: 'ddd', name: 'DDD' }, questions: Array.from({ length: 5 }, (_, i) => ({ question: `Team q ${i}?`, options: ['a', 'b', 'c', 'd'], correct: 2 })) });
    expect(team?.candidates[0]).toMatchObject({ answer: 'c', source: 'kpopVerse Team quiz, Invented Team Quiz' });
    expect(team?.candidates[0]!.options).toHaveLength(4);
    const p = planWeek(base({ quizPools: [pool('aaa'), team!] }));
    expect(types(p, 'quiz').map((x) => (x.post.payload as never as { groupSlug: string }).groupSlug)).toEqual(['aaa', 'ddd']);
  });
});

describe('Kpopdle drafts', () => {
  it('the five allowed hints and nothing about the answer or a birth date', () => {
    const p = planWeek(base());
    for (const x of types(p, 'kpopdle')) {
      const json = JSON.stringify(x.post);
      expect(json).not.toMatch(/birth|born|\bage\b|date_of|dob|entity|idol_id|answer/i);
      const pl = x.post.payload as never as { hints: Record<string, unknown>; gameNo: number; playUrl: string };
      expect(Object.keys(pl.hints).sort()).toEqual(['agency', 'debutYear', 'generation', 'groupSize', 'position']);
      expect(pl.gameNo).toBe(100);
    }
    const story = types(p, 'kpopdle', 'story')[0]!.post.payload as never as { story: { hintIndex: number; hintCount: number; clueLabel: string } };
    expect(story.story).toMatchObject({ hintIndex: 1, hintCount: 3, clueLabel: 'GENERATION' });
  });

  it('no Kpopdle post, feed or Story, the day the idol of the day is under 18 or not known to be an adult', () => {
    const kp = new Map<string, KpopdleDay | null>(WEEK.map((d) => [d, day(d)]));
    kp.set('2026-12-16', day('2026-12-16', { adult: false }));
    kp.set('2026-12-17', day('2026-12-17', { adult: null }));
    kp.set('2026-12-18', null);
    const p = planWeek(base({ kpopdle: kp }));
    const dates = types(p, 'kpopdle').map((x) => x.post.scheduled_at?.slice(0, 10));
    for (const d of ['2026-12-16', '2026-12-17', '2026-12-18']) expect(dates).not.toContain(d);
    expect(types(p, 'kpopdle', 'single')).toHaveLength(0);
    expect(types(p, 'kpopdle', 'story')).toHaveLength(4);
    expect(p.skipped.kpopdle_idol_not_adult_or_unknown).toBeGreaterThanOrEqual(3);
  });

  it('refuses a day with fewer than two hints', () => {
    expect(kpopdleRefusal(day('2026-12-16', { hints: { generation: null, debutYear: 2021, agency: null, position: null, groupSize: null } }))).toBe('kpopdle_too_few_hints');
    expect(kpopdleRefusal(day('2026-12-16'))).toBeNull();
    expect(kpopdleRefusal(null)).toBe('kpopdle_no_day');
  });
});

describe('birthdays', () => {
  it('a Story for each birthday of the day, spaced 20 minutes, a month and a day only, the text version of the chosen template', () => {
    const p = planWeek(base({ birthdays: [bd(1, 'zzz', '2026-12-15', 12, 15), bd(2, 'yyy', '2026-12-15', 12, 15)], settings: { caps: { feed_per_day: 2, story_per_day: 5, min_gap_hours: 3 }, birthday_template: 'bday-3' } }));
    const s = types(p, 'birthday', 'story');
    expect(s.map((x) => x.post.scheduled_at)).toEqual(['2026-12-15T09:00:00.000Z', '2026-12-15T09:20:00.000Z']);
    expect(s[0]!.post.template).toBe('bday-3-neon');
    const payload = s[0]!.post.payload as never as { month: number; day: number; photo: unknown };
    expect(payload).toMatchObject({ month: 12, day: 15, photo: null });
    expect(Object.keys(payload).join(',')).not.toMatch(/year|age|birth|date/i);
    expect(types(p, 'birthday', 'single')).toHaveLength(0);
  });

  it('a feed post only for the top 30 groups, at most 3 a week, best ranked first, and a free time that keeps the 3 hour gap', () => {
    const top = Array.from({ length: 30 }, (_, i) => `g${i}`);
    const list = [bd(1, 'g5', '2026-12-14'), bd(2, 'g1', '2026-12-15'), bd(3, 'g0', '2026-12-16'), bd(4, 'g2', '2026-12-17'), bd(5, 'outside', '2026-12-18')];
    const p = planWeek(base({ birthdays: list, topGroups: top }));
    const feed = types(p, 'birthday', 'single');
    expect(feed.map((x) => (x.post.payload as never as { idolId: number }).idolId)).toEqual([3, 2, 4]);
    expect(feed).toHaveLength(3);
    expect(p.skipped.birthday_feed_over_weekly_cap).toBe(1);
    for (const f of feed) {
      const t = Date.parse(f.post.scheduled_at as string);
      for (const o of p.posts.filter((x) => x.post.format !== 'story' && x !== f && x.post.scheduled_at?.slice(0, 10) === f.post.scheduled_at?.slice(0, 10))) {
        expect(Math.abs(Date.parse(o.post.scheduled_at as string) - t)).toBeGreaterThanOrEqual(3 * 3_600_000);
      }
    }
    expect(feed.every((f) => (f.post.payload as never as { groupSlug: string }).groupSlug !== 'outside')).toBe(true);
  });

  it('never more Stories a day than the cap leaves (5 minus the hint and the debate)', () => {
    const many = Array.from({ length: 6 }, (_, i) => bd(i + 1, `g${i}`, '2026-12-15', 12, 15));
    const p = planWeek(base({ birthdays: many }));
    expect(types(p, 'birthday', 'story')).toHaveLength(3);
    expect(p.skipped.birthday_story_over_daily_cap).toBe(3);
  });
});

describe('article and explainer drafts, debates', () => {
  it('only from accepted ideas, with empty text for the owner and the source named; the source title is never copied', () => {
    const p = planWeek(base({ ideas: [idea(1, 'Secret headline words that must stay out'), idea(2)] }));
    const a = types(p, 'article')[0]!;
    expect(a.ideaId).toBe(1);
    expect(a.post).toMatchObject({ idea_id: 1, publish_mode: 'manual', dedupe_key: 'sched:article:idea:1' });
    const pl = a.post.payload as never as { title: string; summary: string; source: { name: string; url: string; dateLabel: string }; image: unknown };
    expect(pl).toMatchObject({ title: '', summary: '', image: null, source: { name: 'YG Life', url: 'https://yg.invalid/a/1', dateLabel: '10 December' } });
    expect(JSON.stringify(p.posts)).not.toContain('Secret headline');
    expect(types(p, 'explainer')[0]!.ideaId).toBe(2);
    expect(planWeek(base({ ideas: [] })).posts.filter((x) => x.post.post_type === 'article' || x.post.post_type === 'explainer')).toHaveLength(0);
  });

  it('the debate Story is posted by hand, uses an unused question, and a question already used is skipped', () => {
    const history = [{ post_type: 'debate' as const, status: 'published_by_hand' as const, created_at: '2026-12-01', payload: { type: 'debate', question: 'Debate 0?' } as never }];
    const p = planWeek(base({ history }));
    const d = types(p, 'debate');
    expect(d.every((x) => x.post.publish_mode === 'manual' && x.post.format === 'story')).toBe(true);
    expect((d[0]!.post.payload as never as { question: string }).question).toBe('Debate 1?');
    expect((d[0]!.post.payload as never as { stickerText: { a: string; b: string } }).stickerText).toEqual({ a: 'A1', b: 'B1' });
    expect(p.skipped.no_debate_question).toBeUndefined();
  });
});

describe('quiz pools from the repo', () => {
  it('shapes and options: numbers get neighbours, a short name gets other short names, a fact with no honest wrong option is dropped', () => {
    expect(shapeOf('2021')).toBe('year');
    expect(shapeOf('Five')).toBe('word');
    expect(shapeOf('7')).toBe('digits');
    expect(shapeOf('HYBE')).toBe('text');
    const y = optionsFor('When did they debut?', '2021', ['2021', 'Five'], 2026)!;
    expect(y[0]).toBe('2021');
    expect(y.length).toBeGreaterThanOrEqual(3);
    expect(new Set(y).size).toBe(y.length);
    expect(optionsFor('How many members?', 'Five', ['Five'], 2026)!.slice(0, 1)).toEqual(['Five']);
    expect(optionsFor('Which label?', 'HYBE', ['HYBE'], 2026)).toBeNull();
    expect(optionsFor('Which label is HYBE?', 'HYBE', ['HYBE', 'JYP', 'SM', 'YG'], 2026)!.includes('HYBE')).toBe(true);
    expect(optionsFor('Which is better, SM or JYP?', 'JYP', ['JYP', 'SM', 'YG', 'Cube'], 2026)!.includes('SM')).toBe(false);
  });

  it('the real verified trivia files give pools where every candidate has its answer among 3 or 4 options and a source', () => {
    const pools = sourcedPools(2026);
    expect(pools.length).toBeGreaterThan(0);
    for (const p of pools) {
      expect(p.candidates.length).toBeGreaterThanOrEqual(4);
      for (const c of p.candidates) {
        expect(c.options[0]).toBe(c.answer);
        expect(c.options.length).toBeGreaterThanOrEqual(3);
        expect(c.options.length).toBeLessThanOrEqual(4);
        expect(new Set(c.options.map((o) => o.toLowerCase())).size).toBe(c.options.length);
        expect(c.source.length).toBeGreaterThan(0);
        expect(c.text).toMatch(/\?$/);
      }
    }
    expect(poolFromSourcedFile({ version: 1, group: 'x', reviewed: '2026-01-01', wikipedia: 'w', officialSite: null, wikidata: null, members: [], groupsData: { name: 'X', generation: null, memberCount: null, readAt: '2026-01-01' }, facts: [] }, 2026)).toBeNull();
  });

  it('a Team quiz keeps only multiple choice questions with 4 text options and a valid answer', () => {
    const q = (o: unknown) => teamPool({ id: 'q', title: 'T', group: { slug: 'g', name: 'G' }, questions: Array.from({ length: 4 }, () => o) });
    expect(q({ question: 'a?', options: ['1', '2', '3', '4'], correct: 0 })).not.toBeNull();
    expect(q({ question: 'a?', options: ['1', '2', '3'], correct: 0 })).toBeNull();
    expect(q({ question: 'a?', options: ['1', '2', '3', '4'], correct: 9 })).toBeNull();
    expect(q({ question: 'a?', options: ['1', '2', '3', '4'], correct: 0, image_url: 'https://x.invalid/i.jpg' })).toBeNull();
    expect(q({ question: 'a?', correct: true })).toBeNull();
  });
});
