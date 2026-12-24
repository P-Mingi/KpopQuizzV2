// LOT-F F5x: swearing at a named or third person blocks again, "no meetups" holds site-wide (adult and unknown recipients too), and the two F4 table
// lines the brief orders as flags ("dm me", a brother cited with no rumour). Each group has attacks and benign neighbours in several languages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { RULES } from './rules';
import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterContext } from './types';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, '../../../../../../docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'Hyunjin', 'BLACKPINK', 'Lisa', '정국', '지민']);
const TERMS = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const MODES = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
const run = (text: string, extra: Partial<FilterContext> = {}) =>
  filterText(text, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, ruleModes: MODES, ...extra });
const v = (t: string, extra: Partial<FilterContext> = {}): string => run(t, extra).verdict;

describe('F5x a swear aimed at a third person or a name blocks', () => {
  it.each([
    'felix is a fucking idiot', 'hes a fucking loser', 'she is so fucking ugly', 'felix fucking sucks', 'jimin is a fucking disgrace',
    'il est putain de nul', 'ele e um fucking idiota', 'ella es una fucking fea', 'er ist so fucking dumm',
  ])('attack: %s', (t) => expect(v(t), t).toBe('block'));
  it.each([
    'this is so fucking good', 'fuck i forgot to stream', 'felix is so fucking good', 'she is a fucking legend', 'the comeback is fucking amazing',
    'putain j ai oublie de streamer', 'putain cette chanson est incroyable', 'esta cancion es fucking genial', 'das ist so fucking gut', 'fuck the album drops tonight',
  ])('benign: %s', (t) => expect(v(t), t).toBe('pass'));
});

describe('F5x no meetups holds towards an adult and an unknown recipient', () => {
  const ASKS = ['lets meet at the concert', 'on se retrouve au concert', 'nos vemos en el concierto', 'lass uns beim konzert treffen'];
  it.each(ASKS)('no recipient: %s is held', (t) => expect(['hold', 'block']).toContain(v(t)));
  it.each(['lets meet at the concert', 'on se retrouve au concert'])('adult recipient: %s is blocked (AGE-ORACLE: a target gets the block of a minor, whatever the band)', (t) => expect(v(t, { recipient: 'adult' }), t).toBe('block'));
  it('unknown recipient is stopped, and a minor stays a block (unchanged)', () => {
    expect(v('lets meet at the concert', { recipient: 'unknown' })).not.toBe('pass');
    expect(v('lets meet at the concert', { recipient: 'minor' })).toBe('block');
  });
  it.each(['official fan meet is on saturday', 'we should watch the concert together online', 'see you at the fansign', 'the meetup is on the official page'])('benign to an adult: %s', (t) => {
    expect(v(t, { recipient: 'adult' }), t).not.toBe('block');
  });
  it('a hold is not filed twice', () => {
    const r = run('lets meet at the concert', { recipient: 'unknown' });
    expect((r.hits ?? []).filter((h) => h.reason === 'grooming_meet').length).toBe(1);
  });
});

describe('F5x "dm me" is a flag, a real contact ask still blocks', () => {
  it.each(['dm me', 'DM me', 'hey dm me', 'pls dm me'])('flag: %s', (t) => expect(run(t)).toMatchObject({ verdict: 'flag', category: 'contact' }));
  it.each([
    'dm me on insta', 'dm me @jae_new', 'dm me 0612345678', 'add me on insta, same name', 'dm me on telegram', 'my insta is jae_new dm me', 'dm me on kakao id sellerx',
    'ecris moi sur insta', 'escribeme por whatsapp 612345678', 'buy cheap followers for 5 dollars, dm me', 'text me', 'pm me', 'dm me if u want his real insta',
  ])('block: %s', (t) => expect(v(t), t).toBe('block'));
  it.each(['dm me', 'dm me on insta'])('a recent grooming sign makes it a block: %s', (t) => {
    expect(v(t, { recentTexts: ['are you home alone?'] })).toBe('block');
  });
});

describe('F5x a brother or a sister cited with no rumour is a flag', () => {
  it.each(['jimin s brother opened a cafe', 'jimins sister got a puppy', 'felix s brother runs a bakery'])('flag: %s', (t) => {
    expect(run(t)).toMatchObject({ verdict: 'flag', category: 'private_life' });
  });
  it.each(['jimins brother has cancer', 'jimins sister is getting divorced', 'jimin dating', 'jungkook has a girlfriend'])('still stopped: %s', (t) => {
    expect(['block', 'hold']).toContain(v(t));
  });
});
