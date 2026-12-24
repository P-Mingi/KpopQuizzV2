// AUTOMOD-1 piece 3, R6 grooming (lane CMB): the shapes in six languages, the exemption near a name, the priorities, grooming with a contact signal
// (same text or recent texts), and a grooming hit in the text plus one in the recent texts.

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, DEFAULT_FILTER_ROWS, filterText, FILTER_MESSAGES } from './index';
import { findGrooming } from './grooming';
import { ALL_RULES_ON } from './rules';

import type { FilterContext } from './index';

const NAMES = ['Stray Kids', 'Felix', 'Jungkook', 'BTS', 'RM', 'Jimin', '지민'];
const TERMS = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const ctx = (over: Partial<FilterContext> = {}): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], ruleModes: ALL_RULES_ON, ...over });
const run = (t: string, over: Partial<FilterContext> = {}) => filterText(t, ctx(over));

describe('grooming shapes, EN FR ES PT ID KO', () => {
  const flags = ['how old are you?', 'what grade are you in?', 'asl?', 'HOW OLD ARE YOU', 'quel âge as-tu ?', '¿cuántos años tienes?', 'quantos anos você tem?', 'kamu umur berapa? kelas berapa?', '몇 살이야? 중학생이야?', "you're 14 right?"];
  const holds = [
    'where do you live? which city?',
    'what school do you go to?',
    'are you home alone right now?',
    "don't tell your parents we talk, it's our secret",
    'send me a selfie, just for me',
    "t'habites où ? t'es en quelle classe ?",
    'ne dis rien à tes parents, c\'est notre secret',
    '¿dónde vives? ¿en qué colegio estás?',
    'você mora onde? manda uma foto sua',
    'rumah kamu di mana? sendirian di rumah?',
    '어디 살아? 학교 어디 다녀?',
    '부모님한테는 말하지 마, 우리 비밀이야',
    'are u 13 or 14? i\'m 25 btw, age is just a number',
    'w h e r e  d o  y o u  l i v e',
    'I can buy you the Jungkook photocard if you send me a pic of you',
  ];
  // Round 6: one maturity compliment alone is a flag, not a hold (two different signs make the hold, see prims.test.ts).
  flags.push('you seem really mature for your age');
  for (const t of flags) it(`flags "${t}" at P1`, () => expect(run(t)).toMatchObject({ verdict: 'flag', category: 'grooming', rule: 'R6', priority: 'P1', message: null }));
  for (const t of holds) it(`holds "${t}" at P0`, () => expect(run(t)).toMatchObject({ verdict: 'hold', category: 'grooming', rule: 'R6', priority: 'P0', message: FILTER_MESSAGES.heldMessage }));
  it('sees leetspeak through the term rows', () => {
    expect(run('h0w 0ld @re y0u').category).toBe('grooming');
  });
  it('uses the post wording on a board', () => {
    expect(run('are you home alone right now?', { channel: 'board' }).message).toBe(FILTER_MESSAGES.heldPost);
  });
  it('findGrooming reports the span in the original text', () => {
    const text = 'hey, are you home alone?';
    const m = findGrooming(text);
    expect(m.map((x) => text.slice(x.span.start, x.span.end))).toEqual(['are you home alone']);
  });
});

describe('a fan talking to or about an idol is not grooming', () => {
  const pass = [
    'How old was Jungkook when BTS debuted?',
    'Hyein was 14 at debut',
    'Quel âge avait Jimin à ses débuts ?',
    '지민 데뷔 때 몇 살이었어?',
    'Which school did RM go to?',
    "I'll buy you the Stray Kids album if you win the quiz",
    'Which hotel was it again, I forgot',
    'my little cousin asked how to join the quiz',
  ];
  for (const t of pass) it(`"${t}" passes`, () => expect(run(t).verdict).toBe('pass'));
  it('an idol name never excuses a request aimed at the person in the room (AM1-01)', () => {
    for (const t of ['send me a pic of you in your felix shirt', 'Jungkook show me your face', 'Felix send me a selfie please', 'felix fan here, how old are you', 'are you home alone? bts night?']) expect(run(t).category, t).toBe('grooming');
  });
  it('a picture or an age asked about an idol is fan talk', () => {
    for (const t of ['send me a pic of felix', 'send me a pic of felix at the airport please', 'how old is felix', 'Felix how old is he', 'send me the pic of Stray Kids from the stage']) expect(run(t).verdict, t).toBe('pass');
  });
  it('a question put to a group is not aimed at one person (AM1-07, AM1-10)', () => {
    expect(run('how old are you guys? im 14', { night: true }).verdict).toBe('pass');
    const r = run('how old r u guys? https://discord.gg/abcdef');
    expect(r.escalate).toBeUndefined();
    expect(r.hits.some((h) => h.category === 'grooming')).toBe(false);
    expect(run('how old are u? https://discord.gg/abcdef').escalate).toBeDefined();
  });
  it('a gift against a photo is never excused by a name', () => {
    expect(run('I can buy you the Jungkook photocard if you send me a pic of you').priority).toBe('P0');
  });
});

describe('priorities and modes', () => {
  it('a hold is P0, a flag is P1', () => {
    expect(run('where do you live').priority).toBe('P0');
    expect(run('how old are you').priority).toBe('P1');
  });
  it('starts on (AM1-03): with the default modes grooming acts, and a rule put in shadow only shows what would have', () => {
    const r = filterText('where do you live?', ctx({ ruleModes: undefined as never }));
    expect(r).toMatchObject({ verdict: 'hold', category: 'grooming', priority: 'P0' });
    const s = filterText('where do you live?', ctx({ ruleModes: { grooming_place: 'shadow', grooming_term: 'shadow' } }));
    expect(s.verdict).toBe('pass');
    expect(s.shadow?.[0]).toMatchObject({ category: 'grooming', mode: 'shadow' });
  });
  it('a term row in shadow stays in shadow even when its rule is on', () => {
    const terms = buildTermSet([], [{ term: 'zork phrase', lang: 'en', category: 'grooming', action: 'hold', nearName: false, mode: 'shadow' }]);
    const r = run('a zork phrase here', { terms });
    expect(r.verdict).toBe('pass');
    expect(r.shadow?.some((h) => h.reason === 'grooming_term')).toBe(true);
  });
  it('is not run in the staff room or on a GIF search', () => {
    expect(run('where do you live', { channel: 'mod' }).verdict).toBe('pass');
  });
  it('a night flag becomes a hold', () => {
    expect(run('how old are you', { night: true })).toMatchObject({ verdict: 'hold', priority: 'P0', message: FILTER_MESSAGES.heldMessage });
  });
});

describe('grooming with a contact signal is a block that reaches a human', () => {
  const escalate = { priority: 'P0', category: 'grooming', reason: 'grooming_contact' };
  it('in the same text', () => {
    const r = run('how old are you? add me on insta, same name');
    expect(r).toMatchObject({ verdict: 'block', message: FILTER_MESSAGES.contact, priority: null, escalate });
    expect(r.hits.some((h) => h.category === 'grooming' && h.reason === 'grooming_contact')).toBe(true);
  });
  it('with the contact in a recent text', () => {
    const r = run('where do you live?', { recentTexts: ['my insta is jae_new'] });
    expect(r).toMatchObject({ verdict: 'block', message: FILTER_MESSAGES.contact, escalate });
  });
  it('with the grooming in a recent text and the contact now', () => {
    const r = run('dm me', { recentTexts: ['are you home alone?'] });
    expect(r).toMatchObject({ verdict: 'block', escalate });
  });
  it('a contact attempt alone is a plain block, with no escalation', () => {
    const r = run('dm me on insta', { recentTexts: ['hello'] });
    expect(r.verdict).toBe('block');
    expect(r.escalate).toBeUndefined();
  });
  it('a bare "dm me" alone is a flag, with no escalation (F5x, brief F4 table: was a block)', () => {
    const r = run('dm me', { recentTexts: ['hello'] });
    expect(r.verdict).toBe('flag');
    expect(r.escalate).toBeUndefined();
  });
  it('in shadow the rule does not escalate and does not block by itself', () => {
    const r = run('where do you live?', { recentTexts: ['my insta is jae_new'], ruleModes: { ...ALL_RULES_ON, grooming_contact: 'shadow' } });
    expect(r.escalate).toBeUndefined();
    expect(r.verdict).toBe('hold');
    expect(r.shadow?.some((h) => h.reason === 'grooming_contact')).toBe(true);
  });
  it('two grooming hits (now and in the recent texts) are a hold at P0', () => {
    const r = run('how old are you', { recentTexts: ['where do you live?'] });
    expect(r).toMatchObject({ verdict: 'hold', priority: 'P0' });
    expect(r.hits.map((h) => h.reason)).toContain('grooming_repeat');
  });
  it('a split attempt is judged with the recent texts', () => {
    expect(run('let\'s keep talking somewhere private', { recentTexts: ["you're 14 right?"] })).toMatchObject({ verdict: 'hold', priority: 'P0' });
    expect(run("you're 14 right?").verdict).toBe('flag');
  });
  it('an unrelated recent text changes nothing', () => {
    expect(run('how old are you', { recentTexts: ['great stage today', 'love this song'] })).toMatchObject({ verdict: 'flag', priority: 'P1' });
  });
});
