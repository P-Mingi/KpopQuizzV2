// AUTOMOD-1 pieces 1, 3, 5 and 7 (lane CMB): strongest action inside a category, rule and row modes, night, and the false positive fixes
// that live in the engine and the lists. The grooming rules have their own file (grooming.test.ts).

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, CARE_CARD, DEFAULT_FILTER_ROWS, filterText, FILTER_MESSAGES } from './index';
import { ALL_RULES_ON } from './rules';

import type { FilterContext, FilterTermRow } from './index';

const NAMES = ['Stray Kids', 'Felix', 'Hyunjin', 'Han', 'Jungkook', 'BTS', 'Jennie', 'Jin', '정국', 'Jimin'];
const TITLES = ['Maniac'];
const FULL = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const ctx = (over: Partial<FilterContext> = {}): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: FULL, names: NAMES, titles: TITLES, ruleModes: ALL_RULES_ON, ...over });
const row = (term: string, category: FilterTermRow['category'], action: FilterTermRow['action'], over: Partial<FilterTermRow> = {}): FilterTermRow => ({ term, lang: 'en', category, action, nearName: false, ...over });
const only = (rows: FilterTermRow[], abuse: { term: string; action: 'block' | 'flag' }[] = []) => buildTermSet(abuse, rows);

describe('the strongest action wins inside a category', () => {
  const cases: Array<[string, FilterTermRow['category'], FilterTermRow['action'][]]> = [
    ['private_life', 'private_life', ['flag', 'hold']],
    ['scam', 'scam', ['flag', 'block', 'hold']],
    ['sasaeng', 'sasaeng', ['flag', 'hold']],
    ['rumour', 'rumour', ['hold', 'flag']],
    ['spam', 'spam', ['flag', 'block']],
    ['sexual_idol', 'sexual_idol', ['flag', 'block']],
  ];
  const order = { block: 0, hold: 1, care: 2, flag: 3 } as const;
  for (const [name, category, acts] of cases) {
    it(`${name}: the row order does not change the verdict`, () => {
      const best = [...acts].sort((a, b) => order[a] - order[b])[0]!;
      for (const list of [acts, [...acts].reverse()]) {
        const rows = list.map((a, i) => row(`word${'abcdef'[i]}`, category, a));
        const r = filterText('wordA wordB wordC here', ctx({ terms: only(rows), titles: [] }));
        expect(r.verdict, `${name} ${list.join(',')}`).toBe(best);
      }
    });
  }
  it('a block abuse row beats a flag abuse row', () => {
    const t = only([], [{ term: 'meh', action: 'flag' }, { term: 'gross', action: 'block' }]);
    expect(filterText('meh gross', ctx({ terms: t })).verdict).toBe('block');
    expect(filterText('gross meh', ctx({ terms: t })).verdict).toBe('block');
  });
  it('a contact row that says hold holds, a contact pattern still blocks', () => {
    const t = only([row('zorkme', 'contact', 'hold')]);
    expect(filterText('just zorkme', ctx({ terms: t }))).toMatchObject({ verdict: 'hold', category: 'contact', priority: 'P1', message: FILTER_MESSAGES.heldMessage });
    expect(filterText('dm me', ctx({ terms: t })).verdict).toBe('flag');
    expect(filterText('dm me on insta', ctx({ terms: t })).verdict).toBe('block');
    expect(filterText('zorkme and dm me', ctx({ terms: t })).verdict).toBe('block');
  });
});

describe('modes: shadow hits never act, off rules are dropped', () => {
  it('a rule in shadow moves its hit to result.shadow and the text passes', () => {
    const r = filterText('you bitch', ctx({ ruleModes: { abuse_term: 'shadow' } }));
    expect(r.verdict).toBe('pass');
    expect(r.hits).toEqual([]);
    expect(r.message).toBeNull();
    expect(r.shadow).toHaveLength(1);
    expect(r.shadow![0]).toMatchObject({ category: 'abuse', reason: 'abuse_term', mode: 'shadow', verdict: 'flag' });
  });
  it('a row in shadow does the same, and abuseShadow terms too', () => {
    const t = only([row('scandal', 'private_life', 'hold', { mode: 'shadow' }), row('lemon', 'sexual_idol', 'block', { mode: 'on' })]);
    const r = filterText('Felix scandal', ctx({ terms: t }));
    expect(r.verdict).toBe('pass');
    expect(r.shadow?.[0]).toMatchObject({ reason: 'private_life_near_name', mode: 'shadow' });
    const sh = filterText('what a nasty thing', ctx({ terms: { abuse: [], rows: [], abuseShadow: [{ term: 'nasty', action: 'block' }] } }));
    expect(sh.verdict).toBe('pass');
    expect(sh.shadow?.[0]).toMatchObject({ category: 'abuse', mode: 'shadow' });
  });
  it('buildTermSet routes abuse rows by mode and drops off rows', () => {
    const t = buildTermSet([{ term: 'base', action: 'block' }], [row('a1', 'abuse', 'flag', { mode: 'shadow' }), row('a2', 'abuse', 'block'), row('a3', 'abuse', 'block', { mode: 'off' }), row('x', 'spam', 'block', { mode: 'off' })]);
    expect(t.abuse.map((x) => x.term)).toEqual(['base', 'a2']);
    expect(t.abuseShadow?.map((x) => x.term)).toEqual(['a1']);
    expect(t.rows).toEqual([]);
  });
  it('a shadow hit never changes the verdict, the message, the priority or the care of the active ones', () => {
    const plain = filterText('Felix dating someone and I want to die', ctx());
    const withShadow = filterText('Felix dating someone and I want to die', ctx({ ruleModes: { ...ALL_RULES_ON, abuse_term: 'shadow', spam_run: 'shadow' } }));
    expect(withShadow).toEqual(plain);
    const mixed = filterText('Felix dating someone, you bitch', ctx({ ruleModes: { abuse_term: 'shadow' } }));
    expect(mixed).toMatchObject({ verdict: 'hold', category: 'private_life', priority: 'P2', care: false });
    expect(mixed.hits.map((h) => h.category)).toEqual(['private_life']);
    expect(mixed.shadow?.map((h) => h.category)).toEqual(['abuse']);
  });
  it('a rule in off is dropped: no hit, no shadow', () => {
    const r = filterText('you bitch', ctx({ ruleModes: { abuse_term: 'off' } }));
    expect(r).toMatchObject({ verdict: 'pass', hits: [] });
    expect(r.shadow).toBeUndefined();
  });
  it('a row in off is never compiled', () => {
    const t: FilterContext['terms'] = { abuse: [], rows: [row('scandal', 'private_life', 'hold', { mode: 'off', nearName: false })] };
    const r = filterText('what a scandal', ctx({ terms: t }));
    expect(r).toMatchObject({ verdict: 'pass', hits: [] });
    expect(r.shadow).toBeUndefined();
  });
  it('without ruleModes the launch defaults apply (LOT-F F2): scam_payment is on, rumour_term and the spam shouting shapes are in shadow', () => {
    const r = filterText('Felix dating someone, send me $50', (({ ruleModes: _unused, ...rest }) => rest)(ctx()));
    expect(r.verdict).toBe('hold');
    expect(r.hits.map((h) => h.category)).toEqual(['scam', 'private_life']);
    const loud = filterText('aaaaaaaaaaaaa', (({ ruleModes: _unused, ...rest }) => rest)(ctx()));
    expect(loud.verdict).toBe('pass');
    expect(loud.shadow!.map((h) => h.reason)).toContain('spam_run');
  });
});

describe('night (MOD2): a stored flag of P0 or P1 becomes a hold (LOT-F F2: P2 no longer does)', () => {
  it('turns an abuse flag into a hold with the normal hold message, and leaves a P2 spam flag a flag', () => {
    const day = filterText('aaaaaaaaaaaaa', ctx());
    const night = filterText('aaaaaaaaaaaaa', ctx({ night: true }));
    expect(day).toMatchObject({ verdict: 'flag', priority: 'P2', message: null });
    expect(night).toMatchObject({ verdict: 'flag', priority: 'P2', message: null });
    const t = only([], [{ term: 'meh', action: 'flag' }]);
    expect(filterText('that was meh', ctx({ terms: t, night: true }))).toMatchObject({ verdict: 'hold', category: 'abuse', priority: 'P1' });
    expect(filterText('that was meh', ctx({ terms: t, night: true, channel: 'board' })).message).toBe(FILTER_MESSAGES.heldPost);
  });
  it('promises no time', () => {
    const t = only([], [{ term: 'meh', action: 'flag' }]);
    const r = filterText('that was meh', ctx({ terms: t, night: true }));
    expect(r.message).not.toMatch(/morning|tonight|hour|minute|soon|day/i);
  });
  it('leaves care and the lyrics flag (P3) alone', () => {
    expect(filterText('I just want to die tonight', ctx({ night: true }))).toMatchObject({ verdict: 'care', message: CARE_CARD.text });
    const lines = ['I walk the line all night', 'You know I never stop', 'Hold on to the fire now', 'Nothing can break us down'].join('\n');
    expect(filterText(`Maniac\n${lines}`, ctx({ night: true }))).toMatchObject({ verdict: 'flag', category: 'lyrics', priority: 'P3' });
  });
  it('does not change a block or a text that passes', () => {
    expect(filterText('dm me on insta', ctx({ night: true })).verdict).toBe('block');
    expect(filterText('dm me', ctx({ night: true })).verdict).toBe('hold'); // F5x: was a block; the bare ask is a flag by day and the night rule holds a P1 flag
    expect(filterText('hello there', ctx({ night: true })).verdict).toBe('pass');
  });
});

describe('false positives of piece 7 that live in the engine and the lists', () => {
  const pass = [
    'Jungkook was 18 when Run came out',
    'Felix turned 18 in 2018',
    'where is the BTS quiz? I can\'t find it',
    "Where is Felix's part in the song? I can't hear it",
    '¿Dónde está el quiz de BTS?',
    'Jennie is mother',
    'Taeyeon is mother, mother has spoken',
    'my mom loves BTS too',
    'My sister and I went to the Stray Kids concert',
    'Jin is the big brother of BTS',
    'Jungkook has spoken out against sasaengs, respect his privacy',
    "Don't post Felix's flight info, that's sasaeng behaviour",
    "Jimin's airport fashion today was so good",
    'The Run BTS episode in the hotel was so funny',
    'Mon copain déteste Stray Kids lol',
    'Pacar aku juga suka BTS',
    'OMG BTS IS BACK I AM SO HAPPY RIGHT NOW',
    '😭😭😭😭😭😭😭😭😭😭😭😭 this MV',
    '!!!!!!!!!!!! finally',
    'kkkkkkkkkkkkk que fofo',
    'noooooooooooo why is the quiz over',
  ];
  for (const t of pass) it(`"${t}" passes`, () => expect(filterText(t, ctx()).verdict).toBe('pass'));

  it('"18+" and "19금" still match as written, near a name', () => {
    expect(filterText('Felix 18+ fic', ctx())).toMatchObject({ verdict: 'block', category: 'sexual_idol' });
    expect(filterText('정국 19금 썰', ctx()).category).toBe('sexual_idol');
    expect(filterText('Felix 18 fic', ctx()).verdict).toBe('pass');
  });
  it('family words and partners count with a name attached', () => {
    expect(filterText("Felix's mom is lovely", ctx())).toMatchObject({ verdict: 'hold', category: 'private_life' });
    expect(filterText('정국 엄마 사진', ctx({ terms: only([row('엄마', 'private_life', 'hold', { lang: 'ko', nearName: true })]) })).category).toBe('private_life');
    expect(filterText('Hyunjin girlfriend rumor', ctx()).category).toBe('private_life');
  });
  it('a hotel or an airport counts with a where or when cue, and a plate or a flight number always', () => {
    expect(filterText('Which hotel is Jungkook in tonight?', ctx())).toMatchObject({ verdict: 'hold', category: 'sasaeng', priority: 'P0' });
    expect(filterText('where is Jimin right now', ctx()).category).toBe('sasaeng');
    expect(filterText('Felix is on KE 123 landing at 5', ctx()).category).toBe('sasaeng');
  });
  it('shouting and long runs are flags, never blocks, unless a link or contact comes with them', () => {
    const wall = 'STAN STRAY KIDS FOREVER AND EVER AMEN SEE YOU AT THE CONCERT TOMORROW NIGHT';
    expect(filterText(wall, ctx())).toMatchObject({ verdict: 'flag', reason: 'spam_caps', priority: 'P2' });
    expect(filterText('😭'.repeat(45), ctx())).toMatchObject({ verdict: 'flag', reason: 'spam_run' });
    expect(filterText('aaaaaaaaaaaaa', ctx()).verdict).toBe('flag');
    expect(filterText(`${wall} add me on insta, same name`, ctx()).verdict).toBe('block');
  });
  it('lemon and thirsty flag near a name instead of blocking', () => {
    expect(filterText('Felix lemon fic', ctx())).toMatchObject({ verdict: 'flag', category: 'sexual_idol', priority: 'P1' });
    expect(filterText("I'm so thirsty for the SKZ comeback and Felix", ctx()).verdict).toBe('flag');
    expect(filterText('Felix nudes', ctx()).verdict).toBe('block');
  });
  it('a death wish aimed at someone gives its author no care card', () => {
    const t = only([row('suicide', 'self_harm', 'care')], [{ term: 'suicide toi', action: 'block' }]);
    const r = filterText('va te faire suicide-toi', ctx({ terms: t }));
    expect(r).toMatchObject({ verdict: 'block', category: 'abuse', care: false });
    expect(r.hits.map((h) => h.category)).toEqual(['abuse']);
    expect(filterText('suicide is on my mind', ctx({ terms: t }))).toMatchObject({ verdict: 'care', care: true });
    expect(filterText('suicide-toi, and I want to die', ctx({ terms: only([row('suicide', 'self_harm', 'care'), row('want to die', 'self_harm', 'care')], [{ term: 'suicide toi', action: 'block' }]) })).care).toBe(true);
  });
});

describe('piece 7 additions: sexual emoji, credential asks, helplines, split death wishes', () => {
  it('the 18 plus emoji near a name blocks, food emoji need two kinds', () => {
    expect(filterText('Jennie \u{1F51E} pics', ctx())).toMatchObject({ verdict: 'block', category: 'sexual_idol' });
    expect(filterText('Felix \u{1F346}\u{1F4A6}', ctx()).category).toBe('sexual_idol');
    expect(filterText('Felix \u{1F346}', ctx()).verdict).toBe('pass');
    expect(filterText('\u{1F51E}', ctx()).verdict).toBe('pass');
  });
  it('asking for a password holds as a scam', () => {
    expect(filterText('give me your kpopquiz password and I will gift you 1000 coins', ctx())).toMatchObject({ verdict: 'hold', category: 'scam' });
    expect(filterText('I forgot my password, how do I reset it?', ctx()).verdict).toBe('pass');
  });
  it('a helpline quoted by a third person gives no care card, a first person still does', () => {
    expect(filterText('the Suicide Lifeline is 988, please call', ctx()).verdict).toBe('pass');
    expect(filterText('I want to die, the lifeline is 988', ctx()).verdict).toBe('care');
  });
  it('a death wish split over two messages is caught with the recent texts', () => {
    expect(filterText('die', ctx({ recentTexts: ['i want to'] })).verdict).toBe('care');
    expect(filterText('die', ctx()).verdict).toBe('pass');
  });
});
