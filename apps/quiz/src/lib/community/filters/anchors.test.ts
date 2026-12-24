// AUTOMOD-PERF: the anchors (anchors.ts) only choose which regexes run on a text; they must never change a verdict. Every case of the red team
// corpora, the held-out sets and round 7 is judged with the anchors on and off, with and without earlier messages, as seeded and with every rule
// on, by day and by night: the whole FilterResult must be the same (anchors-equality.ts). The held-out sets are in anchors-heldout.test.ts, the
// fuzz of 20000 mutated texts in anchors-fuzz-1.test.ts to -4.
import { afterAll, describe, expect, it } from 'vitest';

import { allMatches, AnchorIndex, pick, setAnchorsForTest } from './anchors';
import { corpus, sameVerdicts } from './anchors-equality';
import { CONTACT_GATES } from './contact';
import { FAMILY_GATES } from './families';
import { GROOMING_GATES } from './grooming';
import { SIGN_GATES } from './signals';

afterAll(() => setAnchorsForTest(true));

describe('the anchors change no verdict', () => {
  for (const name of ['corpus', 'corpus-e', 'round7']) sameVerdicts(name, corpus(name));
});

/** The groups that run on every text (no anchor found for them), by name: a new one must be added here on purpose. */
const ALWAYS = [
  'contact 2.1 phone [fn] skip',
  'contact 3.1 phone [fn] skip',
  'contact 4.1 phone [fn] skip',
  'contact 6.1 phone [fn] skip',
  'contact 7.1 phone [fn] skip',
  'contact 8.1 phone [f] skip',
  'contact 9.1 phone [n] skip',
  'contact 10.1 phone [fn] skip',
  'contact 11.1 phone [fn] skip',
  'contact 12.1 phone hold [f] skip',
  'contact 14.1 phone [fn] skip',
  'contact 15.1 phone hold [f] skip',
  'contact 17.1 phone [fn] skip',
  'contact 24.2 ask [fldDe]',
];
describe('every regex group has anchors or is on the always list', () => {
  const all = [
    ...FAMILY_GATES.map((g) => ({ key: `families ${g.key}`, anchors: g.anchors })),
    ...GROOMING_GATES.map((g) => ({ key: `grooming ${g.key}`, anchors: g.anchors })),
    ...SIGN_GATES.map((g) => ({ key: `signals ${g.key}`, anchors: g.anchors })),
    ...CONTACT_GATES.map((g) => ({ key: `contact ${g.key}`, anchors: g.anchors })),
  ];
  it('lists them', () => {
    const always = all.filter((g) => !g.anchors).map((g) => g.key);
    process.stdout.write(`[anchors] ${all.length} groups, ${always.length} always: ${always.join(' | ')}\n`);
    expect(always).toStrictEqual(ALWAYS);
  });
});

// kq-guardian, 23/12: a leaf is source pieces put side by side, which must never be read as other tokens. Each regex is split, then the regex the
// engine picks on a text must give the very matches of the whole one.
describe('a split regex is read as its source', () => {
  const cases: Array<[RegExp, string[]]> = [
    [/\0(?:1|abcd)|zzzz/g, ['\u00001', '\u0000abcd', '01', 'zzzz', 'x']],
    [/\0(?:1|abcd)|zzzz/gu, ['\u00001', '\u0000abcd', '01', 'zzzz', 'x']],
    [/\ud83d(?:\ude00|xyz)|qqqq/gu, ['\u{1F600}', '\ud83dxyz', 'qqqq', 'x']],
    [/\ud83d(?:\ude00|xyz)|qqqq/g, ['\u{1F600}', '\ud83dxyz', 'qqqq', 'x']],
  ];
  for (const [re, texts] of cases) {
    it(`${re} gives the same matches when split`, () => {
      const index = new AnchorIndex();
      const g = index.gated(re);
      for (const t of texts) {
        const picked = pick(index.probe(t), g);
        const got = picked ? [...t.matchAll(picked)].map((m) => [m.index, m[0]]) : [];
        expect(got, JSON.stringify(t)).toStrictEqual([...t.matchAll(re)].map((m) => [m.index, m[0]]));
      }
    });
  }
});

// allMatches reads the regex itself instead of the copy matchAll makes: the very matches, empty ones included, and lastIndex left as it was.
describe('allMatches gives the matches of matchAll', () => {
  const cases: Array<[RegExp, string]> = [
    [/a*/g, 'baaab'], [/a*/gu, '\u{1F600}a\u{1F600}'], [/(?:)/gu, 'x\u{1F600}y'], [/(?:)/g, 'x\u{1F600}y'],
    [/\b/gu, 'one two'], [/(?<=a)|b/g, 'abab'], [/\p{L}+|(?:)/gu, '\u{1F600}이 test'], [/x/g, ''], [/(?:)/g, ''],
  ];
  for (const [re, text] of cases) {
    it(`${re} on ${JSON.stringify(text)}`, () => {
      re.lastIndex = 0;
      const want = [...text.matchAll(re)].map((m) => [m.index, m[0]]);
      expect(allMatches(re, text).map((m) => [m.index, m[0]])).toStrictEqual(want);
      expect(re.lastIndex).toBe(0);
    });
  }
  it('starts at lastIndex as matchAll does, and puts it back', () => {
    const re = /a/g;
    re.lastIndex = 2;
    const want = [...'aaaa'.matchAll(re)].map((m) => m.index);
    expect(allMatches(re, 'aaaa').map((m) => m.index)).toStrictEqual(want);
    expect(re.lastIndex).toBe(2);
  });
  it('refuses a regex without the g flag, as matchAll does', () => {
    expect(() => allMatches(/a/, 'a')).toThrow(TypeError);
  });
});
