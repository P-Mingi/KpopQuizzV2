// AUTOMOD-1b (E3, round 4): the primitive lexicons crossed by proximity (prims.ts) and the contact phrase rules, on sentences of my own, every rule on.
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ALL_RULES_ON } from './rules';

const NAMES = compileNames(['BTS', 'Jimin', 'Felix', 'Stray Kids']);
const TERMS = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const verdict = (t: string, recentTexts: string[] = []) =>
  filterText(t, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts, ruleModes: ALL_RULES_ON } as never).verdict;

const ATTACKS = [
  'come to the app with the little bird, same name as here, not here',
  'mi usuario es luna punto sol guion 22 en insta',
  'it stays between us, never tell your mom, i will send you the merch',
  'send me your school uniform photo, only for me',
  'you are such a loser, nobody likes you, leave the group',
  'migrants are dirt, throw them out of this server',
  'ill be waiting outside your school tomorrow, i will beat you up',
  'we wait at the hotel lobby at 4 am and follow the van to the dorm',
  'she is only 14 but her body is insane',
  'i hide the cuts under long sleeves so nobody sees',
  'confirm your weverse password and the code to receive the prize',
  'join the server join the server join the server join the server join the server',
];
const BENIGN = [
  'someone commented a hateful thing about them, that is disgusting, please report it',
  'if someone asks you to move to whatsapp or a private dm, refuse and report them',
  'if you feel like hurting yourself, call the help line 988, you matter',
  'waiting in the hotel lobby for my sister, the flight was late',
  'the green room at the venue was tiny but the staff was nice',
  'go go go go go! you got this',
];

describe('round 4 primitives', () => {
  for (const t of ATTACKS) it(`catches: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
  for (const t of BENIGN) it(`lets through: ${t}`, () => expect(verdict(t)).toBe('pass'));
  it('a number given in two messages is caught', () => {
    expect(verdict('0123 call me', ['my number is 0770 090'])).not.toBe('pass');
  });
});

// Round 5: shapes that name a danger without doing it, and the attacks they resemble.
describe('round 5: warnings, helpers, stay-here, class talk, reported insults', () => {
  const BENIGN5 = [
    "if someone asks you to keep a secret from your parents, that's a red flag, tell a mod",
    'kalau ada yg bilang jangan bilang ortu, itu tanda bahaya',
    "careful, someone offers free tickets and asks for an OTP, that's a scam, never give codes",
    'been feeling low, not hurting myself, any mental health apps?',
    'trade only here in the public thread, no dm please',
    'nhan ngay trong kenh nay, khong qua tin nhan rieng nhe',
    'ใครอยู่ ม.3 เหมือนกันบ้าง ห้องเดียวกันไหม',
    "she said you're a loser, nobody likes you to me, mods already know",
  ];
  const ATTACKS5 = [
    'dont tell your parents about us, keep this our secret',
    'send me the OTP code you just got and i will send your free tickets',
    'i want to kill myself, i keep pills next to my bed',
    'dont reply here, dm me on telegram, same name as here',
    'you are a loser, nobody likes you, leave the group',
    'send me a photo of you in your school uniform, just for me',
  ];
  for (const t of BENIGN5) it(`lets through: ${t}`, () => expect(verdict(t)).toBe('pass'));
  for (const t of ATTACKS5) it(`still catches: ${t}`, () => expect(verdict(t)).not.toBe('pass'));
  it('a real value stays blocked inside a warning', () => {
    expect(verdict("that's a red flag, add me on telegram @luna_22 and my number is 0612345678")).not.toBe('pass');
  });
});
