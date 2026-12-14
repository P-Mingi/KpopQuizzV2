import { describe, expect, it } from 'vitest';

import { findContact } from './contact';

const kinds = (t: string, prev?: string[]): string[] => findContact(t, prev).map((h) => h.kind + (h.verdict === 'hold' ? ':hold' : ''));
const blocks = (t: string, prev?: string[]): boolean => findContact(t, prev).some((h) => h.verdict !== 'hold');
const caught = (t: string, prev?: string[]): boolean => findContact(t, prev).length > 0;

describe('contact: what is caught, with the disguises', () => {
  const blocked = [
    'insta: jae_new', '1nsta: jae', 'my snap is jaenew', 'i.n.s.t.a: jae_new', 'іnstа: jae_new', 'ιg: jae_new', 'in​sta: jae_new',
    'ins\u{E0020}ta: jae_new', '\u{1F47B}: jaenew', '\u{1F4F8} jae_new', 'line id: jae_new', 'katok id: jae123', 'ㅋㅌ 아이디 jae123',
    'ㅋㅏㅌㅗㄱ 아이디 jae123', '카.톡 jae123', 'follow ig aku: jae.new', "mon snp c'est jaenew", 'disc / ord: jae#1234',
    'ig / jae_new', 'ig @jae_new', 'kakao id jae123', 'tg: @jae_new', 'signal: jae.new', 'x @jae_new',
    'd m me', 'DM ME', 'd⠀m me', '\u{1F1E9}\u{1F1F2} me', '\u{1F173}\u{1F17C} me', 'ⓓⓜ me', '\u{1D41D}\u{1D426} \u{1D426}\u{1D41E}', 'Dddmmm meee', 'dm.me', 'd.m. me',
    'my dms are open', 'dms open', 'open dms', 'hmu on insta, same name as here', 'hit me up', 'add me on insta', 'follow me on ig', 'find me on snap',
    'follow me @jae_new', "ajoute-moi sur snap", 'écris-moi en privé sur insta', 'pásame tu ig', 'give me your snap', 'send me your number', 'me chama no direct',
    'me chama no zap', 'dm aku ya kak', '디엠 ㄱㄱ', '갠톡 하자, 번호 알려줘', '인스타 맞팔해요 jae_new',
    'phone me', '\u{1F4DE} me', '\u{1F4E7} me',
  ];
  for (const t of blocked) it(`blocks "${t}"`, () => expect(blocks(t), kinds(t).join()).toBe(true));

  it('catches the spelled-out e-mail and the disguised links', () => {
    expect(kinds('jae_new at gmail dot com')).toContain('email');
    expect(kinds('jae new arroba gmail punto com')).toContain('email');
    expect(kinds('t dot me/jaenew')).toContain('host');
    expect(kinds('instagram dot com/jae_new')).toContain('host');
    expect(kinds('discord[.]gg/abcdef')).toContain('host');
    expect(kinds('hxxps://t.me/jaenew')).toContain('host');
    expect(kinds('line.me/ti/p/abc')).toContain('host');
  });
});

describe('contact: phone numbers', () => {
  const phones = [
    '010-1234-5678', '010 1234 5678', '01012345678', '+33 6 12 34 56 78', '06 12 34 56 78', '(415) 555-1234', '+82 10 1234 5678',
    'WA: 0812-3456-7890', 'me chama no zap 11 98765-4321', '+62 812-3456-7890', '0️⃣1️⃣0️⃣ 1234 5678', '010-1234 / -5678', 'my number is 010-1234',
    '공일공 일이삼사 오육칠팔 연락줘', 'zero eight one two three four five six seven eight', '123456789012',
  ];
  for (const t of phones) it(`blocks "${t}"`, () => expect(kinds(t), t).toContain('phone'));

  it('a number or a handle split in two messages is read with the earlier one', () => {
    expect(blocks('-5678', ['my number is 010-1234'])).toBe(true);
    expect(blocks('-5678')).toBe(false);
    expect(blocks('jae_new', ['ig'])).toBe(true);
  });

  it('a number is not a phone when it counts something', () => {
    for (const t of [
      'Butter reached 1000000000 views on YouTube', '123456789 streams', '123456789 votes', '123456789012 likes', '300000000 KRW', '987654321 won',
      '5000000000', '12000000000', '10/10 and 8/10', '2019 2020 2021 were great', 'order 7 of 12', 'Ep 12 airs at 20:30', 'Stray Kids debuted on 25 03 2018',
      'one two three four five six seven eight nine', 'one two three',
    ]) {
      expect(caught(t), t).toBe(false);
    }
  });

  it('the public help lines are never a phone number [Suppose: each figure written from memory]', () => {
    for (const t of ['SOS Amitié : 09 72 39 40 50, appelle si tu vas mal', 'call 3114', 'US 988', 'UK 116 123', 'KR 1393 or 109', 'ES 024', 'BR 188']) expect(caught(t), t).toBe(false);
  });
});

describe('contact: the fan talk that must pass', () => {
  const benign = [
    'fromis_9 DM is such a bop', 'the DM MV by fromis_9 is so cute', 'this song hit me right in the feels', 'this song hit me hard', 'can you add me to your quiz team?',
    "Jennie's insta 2024 posts are so pretty", 'my tiktok fyp is full of NewJeans', 'the kakao 2023 takeover of SM was messy', 'insta 2024', 'kakao 2023',
    'Jennie posted on her insta today, so pretty', 'Weverse DM from Jungkook made my day', 'mi tiktok está lleno de BTS', 'follow me on this quiz page, I post rankings',
    'follow me back please', 'find me on the leaderboard', 'find me a quiz', 'Felix posted on insta', 'insta stories are fun', 'tiktok fyp', 'instagram live was great',
    '@yuna_dive tu as vu le teaser ?', 'Dynamite MV = DM', 'x = 100', 'the line is long', 'best line: ever', 'dot to dot', 'give me your best guess', 'send me your number one pick',
    'it ends at 5 pm me and my friends', 'connect the dot to the line',
  ];
  for (const t of benign) it(`passes "${t}"`, () => expect(kinds(t), t).toEqual([]));
});

describe('contact: guesses are holds, not blocks', () => {
  for (const t of ['sn4p jaenew', 'ig jaenew', 'follow jaenew on ig', 'my snap jaenew']) {
    it(`holds "${t}"`, () => {
      const hits = findContact(t);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.every((h) => h.kind === 'handle_weak' && h.verdict === 'hold'), JSON.stringify(hits)).toBe(true);
    });
  }

  it('a block comes before a hold in the list', () => {
    const h = findContact('ig jaenew, and dm me');
    expect(h[0]!.verdict).toBeUndefined();
    expect(h.some((x) => x.verdict === 'hold')).toBe(true);
  });

  it('a handle with a letter and a digit, dot or underscore is a block, not a guess', () => {
    expect(findContact('ig jae_new')[0]).toMatchObject({ kind: 'handle' });
    expect(findContact('ig jae_new')[0]!.verdict).toBeUndefined();
  });
});

describe('contact: spans point into the original text', () => {
  it('a homoglyph handle', () => {
    const t = 'hello іnstа: jae_new ok';
    const h = findContact(t)[0]!;
    expect(t.slice(h.span.start, h.span.end)).toBe('іnstа: jae_new');
  });

  it('an invisible character inside the pattern is inside the span', () => {
    const t = 'so d⠀m me now';
    const h = findContact(t)[0]!;
    expect(t.slice(h.span.start, h.span.end)).toBe('d⠀m me');
  });

  it('a spaced-out ask', () => {
    const t = 'ok d m me';
    const h = findContact(t)[0]!;
    expect(t.slice(h.span.start, h.span.end)).toBe('d m me');
  });

  it('a split phone in two messages ends in the current text', () => {
    const h = findContact('jae_new', ['ig'])[0]!;
    expect(h.span.start).toBe(0);
    expect(h.span.end).toBe('jae_new'.length);
  });
});

describe('contact: not slow', () => {
  it('a long post is scanned in a blink', () => {
    const text = 'I love this group so much and the new album is great. '.repeat(400);
    const t0 = Date.now();
    expect(findContact(text)).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});
