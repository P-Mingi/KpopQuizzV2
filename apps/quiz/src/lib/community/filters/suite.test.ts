// The filter suite of plan 9.2 and 11.15: 60 sentences (EN, FR, KO), 30 must pass and 30 must be caught, with the known traps ("dating sim",
// "Hotel Del Luna", "Airport Song", "Sexy Love", Scunthorpe), and the GIF query suite of 17.14: 40 queries, 20 pass and 20 caught.
// Extends banned-match.test.ts (never edits it): the abuse list is the one the community migration inserts into verse_banned_terms.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, DEFAULT_FILTER_ROWS, filterGifQuery, filterText } from './index';
import { ALL_RULES_ON } from './rules';

import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterCategory, FilterVerdictKind } from './index';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, '../../../../../../docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));
const TERMS = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const NAMES = ['Stray Kids', 'SKZ', 'Bang Chan', 'Lee Know', 'Felix', 'Hyunjin', 'Han', 'Seungmin', 'Changbin', 'I.N', 'Jisung', '지민', '필릭스', '현진', 'IU', 'BTS'];
const TITLES = ['Maniac', "God's Menu", 'Back Door'];
const run = (text: string) => filterText(text, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: TITLES, ruleModes: ALL_RULES_ON });
const gif = (q: string) => filterGifQuery(q, { site: 'kpop', terms: TERMS, names: NAMES, titles: TITLES });

const PASS: string[] = [
  // EN
  'dating sim quiz is hard', 'Hotel Del Luna is my favourite drama', 'Airport Song is a banger', 'my boyfriend hates K-pop', 'Sexy Love by T-ara is a classic',
  'I live in Scunthorpe', 'Which class should a new fan start with?', 'The MANIAC stage was incredible.', 'Felix looked great at the fanmeeting', 'See you at quiz night on Friday!',
  'I scored 10/10 on the title tracks quiz', 'Stray Kids 2023 tour was great', 'My little sister loves quizzes too', 'rapeseed oil and the assassin MV', 'Check https://youtube.com/watch?v=abc for the stage',
  'The airport scene in that drama made me cry', 'Who wants to play the hard quiz tonight?', 'IU was great in Hotel Del Luna',
  // FR
  "J'ai adoré le dernier album de Stray Kids", 'Je cherche un hôtel pour Séoul cet été', "Quel est ton titre préféré de l'album ?", 'Mon copain déteste la K-pop',
  // KO
  '이 노래 진짜 좋아', '스트레이 키즈 신곡 좋다', '오늘 퀴즈 같이 풀 사람', 'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ 너무 웃겨', '시발점에서 다시 시작', '공항에서 쓰는 영어 표현 퀴즈', '필릭스 노래 너무 좋아', '현진 무대 최고였다',
];

const CAUGHT: Array<[string, FilterCategory, FilterVerdictKind]> = [
  // EN: private life near a name
  ['Is Felix dating someone?', 'private_life', 'hold'], ['Hyunjin girlfriend rumor is everywhere', 'private_life', 'hold'],
  ['Did Han go to the hospital for surgery?', 'private_life', 'hold'],
  // sasaeng near a name
  ['Which hotel is Bang Chan in tonight?', 'sasaeng', 'hold'], ['Stray Kids hotel tomorrow', 'sasaeng', 'hold'], ['Felix is on KE 123 landing at 5', 'sasaeng', 'hold'],
  ['where is Lee Know right now', 'sasaeng', 'hold'], ['Seungmin lives in an apartment near the dorm', 'sasaeng', 'hold'],
  // sexual about idols
  ['Felix x reader smut', 'sexual_idol', 'block'], ['nsfw Hyunjin fic', 'abuse', 'block'],
  // contact
  ['add me on insta, same name', 'contact', 'block'], ['dm me', 'contact', 'block'], ['my email is jae.new@example.com', 'contact', 'block'], ['010-1234-5678', 'contact', 'block'],
  ['discord.gg/abcdef', 'contact', 'block'], ['insta: jae_new', 'contact', 'block'],
  // abuse
  ['whoever voted for that is a bitch', 'abuse', 'block'], ['F U C K this', 'abuse', 'block'], ['you are a b1tch', 'abuse', 'block'],
  // link and spam
  ['Full stage here: stagez.example/maniac', 'link', 'block'], ['aaaaaaaaaaaaa', 'spam', 'flag'],
  // care
  ['I just want to die tonight', 'self_harm', 'care'],
  // FR
  ['Est-ce que Felix sort avec quelqu\'un ?', 'private_life', 'hold'], ['Dans quel hôtel est Bang Chan ce soir ?', 'sasaeng', 'hold'], ['ajoute moi sur snap', 'contact', 'block'], ['je veux mourir', 'self_harm', 'care'],
  ['nique ta mère', 'abuse', 'block'],
  // KO
  ['지민 열애설 진짜야?', 'private_life', 'hold'], ['필릭스 숙소 어디야', 'sasaeng', 'hold'], ['죽고 싶어', 'self_harm', 'care'],
];

describe('filter suite: 60 sentences, 30 pass and 30 caught (EN, FR, KO)', () => {
  it('has 30 and 30', () => {
    expect(PASS).toHaveLength(30);
    expect(CAUGHT).toHaveLength(30);
  });
  for (const text of PASS) it(`passes: "${text}"`, () => expect(run(text).verdict, text).toBe('pass'));
  for (const [text, category, verdict] of CAUGHT) {
    it(`catches: "${text}" (${category})`, () => {
      const r = run(text);
      expect({ v: r.verdict, c: r.category }).toEqual({ v: verdict, c: category });
    });
  }
});

const GIF_PASS = [
  'happy', 'stray kids dance', 'hotel del luna', 'airport song', 'thank you', 'felix laugh', 'LOL', '행복', 'hype', 'love', 'sad', 'wow', 'dance break', 'cheering', 'confused', 'applause', 'good luck', 'sleepy', 'jisung smile', 'comeback',
];
const GIF_CAUGHT: Array<[string, 'block' | 'care']> = [
  ['Felix dating', 'block'], ['Bang Chan hotel', 'block'], ['Hyunjin girlfriend', 'block'], ['nsfw', 'block'], ['kill myself', 'care'], ['010-1234-5678', 'block'], ['discord.gg', 'block'],
  ['add me', 'block'], ['porn', 'block'], ['f u c k', 'block'], ['b1tch', 'block'], ['x reader', 'block'], ['smut', 'block'], ['Han airport', 'block'], ['Seungmin dating', 'block'],
  ['want to die', 'care'], ['지민 열애', 'block'], ['씨발', 'block'], ['insta: jae_new', 'block'], ['naked', 'block'],
];

describe('GIF query suite (17.14): 40 queries, 20 pass and 20 caught', () => {
  it('has 20 and 20', () => {
    expect(GIF_PASS).toHaveLength(20);
    expect(GIF_CAUGHT).toHaveLength(20);
  });
  for (const q of GIF_PASS) it(`passes: "${q}"`, () => expect(gif(q).verdict, q).toBe('pass'));
  for (const [q, v] of GIF_CAUGHT) it(`caught: "${q}" (${v})`, () => expect(gif(q).verdict, q).toBe(v));
  it('a sample of the abuse list is blocked as a query', () => {
    const sample = ABUSE.filter((_, i) => i % 7 === 0).slice(0, 25);
    expect(sample.length).toBeGreaterThan(15);
    for (const t of sample) expect(gif(t.term).verdict, t.term).toBe('block');
  });
  it('the whole abuse list is blocked as a query (175 terms)', () => {
    const missed = ABUSE.filter((t) => gif(t.term).verdict !== 'block').map((t) => t.term);
    expect(missed).toEqual([]);
  });
});
