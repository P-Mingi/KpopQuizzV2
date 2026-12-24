import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, CARE_CARD, DEFAULT_FILTER_ROWS, filterGifMeta, filterGifQuery, filterText, FILTER_MESSAGES, duplicateKey } from './index';

import { ALL_RULES_ON } from './rules';

import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterContext, GifFilterContext } from './index';

// The real abuse list: the terms the community migration puts into verse_banned_terms.
const here = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.resolve(here, '../../../../../../docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));

const NAMES = ['Stray Kids', 'SKZ', 'Bang Chan', 'Lee Know', 'Felix', 'Hyunjin', 'Han', 'Seungmin', 'Changbin', 'I.N', '지민', '필릭스', 'IU'];
const TITLES = ['Maniac', "God's Menu", 'Back Door'];
// The lists once the owner switched every row and every rule on (the shadow behaviour is tested in modes.test.ts).
const TERMS = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));

const ctx = (over: Partial<FilterContext> = {}): FilterContext => ({
  site: 'kpop',
  channel: 'chat',
  tier: 'member',
  terms: TERMS,
  names: NAMES,
  titles: TITLES,
  ruleModes: ALL_RULES_ON,
  ...over,
});

const ZW = String.fromCharCode(0x200b);
const COMBINING = String.fromCharCode(0x0336, 0x0301);

describe('the 175 abuse terms are loaded', () => {
  it('has the five languages worth of terms', () => {
    expect(ABUSE.length).toBeGreaterThan(150);
  });
});

describe('pass: ordinary talk, titles and traps', () => {
  const clean = [
    'dating sim quiz is hard',
    'Hotel Del Luna is my favourite drama',
    'IU was great in Hotel Del Luna',
    'Airport Song is a banger',
    'my boyfriend hates K-pop',
    'Sexy Love by T-ara is a classic',
    'I live in Scunthorpe',
    'See you at quiz night on Friday!',
    'The MANIAC stage was incredible.',
    'Felix looked great at the fanmeeting',
    'Which quiz should a new fan start with?',
    'I scored 10/10 on the title tracks quiz',
    'Stray Kids 2023 tour was great',
    'Check https://youtube.com/watch?v=abc for the full stage',
    'More here: www.wikipedia.org/wiki/Stray_Kids',
    'https://open.spotify.com/track/123 is on repeat',
    'Join us on https://m.youtube.com/watch?v=1',
    'Great.Thanks for the tip',
    'Je cherche un hôtel pour Séoul',
    'J ai adoré le dernier album de Stray Kids',
    '이 노래 진짜 좋아',
    'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ 너무 웃겨',
    '스트레이 키즈 신곡 좋다',
    'rapeseed oil and the assassin MV',
    'Rank: 1 Maniac 2 Back Door 3 that one',
  ];
  for (const text of clean) {
    it(`"${text}" passes`, () => {
      const r = filterText(text, ctx());
      expect({ text, verdict: r.verdict, reason: r.reason }).toEqual({ text, verdict: 'pass', reason: null });
    });
  }
});

describe('R2 private life: held near a name, P2', () => {
  it('holds "Is Felix dating someone?"', () => {
    const r = filterText('Is Felix dating someone?', ctx());
    expect(r).toMatchObject({ verdict: 'hold', category: 'private_life', rule: 'R2', priority: 'P2', message: FILTER_MESSAGES.heldMessage });
  });
  it('the spans point at the word and at the name, in the original text', () => {
    const text = 'Is Felix dating someone?';
    const r = filterText(text, ctx());
    expect(r.spans.map((s) => [s.role, text.slice(s.start, s.end)])).toEqual([['term', 'dating'], ['name', 'Felix']]);
  });
  it('uses the post wording on a board and in comments', () => {
    expect(filterText('Is Felix dating someone?', ctx({ channel: 'board' })).message).toBe(FILTER_MESSAGES.heldPost);
    expect(filterText('Is Felix dating someone?', ctx({ channel: 'comment' })).message).toBe(FILTER_MESSAGES.heldPost);
  });
  it('is 8 tokens wide, no more', () => {
    expect(filterText('Felix one two three four five six seven dating', ctx()).verdict).toBe('hold'); // distance 8
    expect(filterText('Felix one two three four five six seven eight dating', ctx()).verdict).toBe('pass'); // distance 9
    expect(filterText('dating one two three four five six seven Felix', ctx()).verdict).toBe('hold');
  });
  it('works with Hangul names and particles', () => {
    expect(filterText('지민 열애설 진짜야?', ctx()).category).toBe('private_life');
    expect(filterText('지민이 열애설', ctx()).category).toBe('private_life');
  });
  it('a multi-word name matches as one word, and a single capital letter only as a capital', () => {
    expect(filterText('is Leeknow dating anyone', ctx()).category).toBe('private_life');
    const v = ctx({ names: ['V'] });
    expect(filterText('Is V dating someone?', v).category).toBe('private_life');
    expect(filterText('is v dating someone?', v).verdict).toBe('pass');
  });
  it('accepts compiled names and a plain array alike', () => {
    const compiled = compileNames(NAMES);
    expect(filterText('Is Felix dating someone?', ctx({ names: compiled })).category).toBe('private_life');
  });
});

describe('R3 sasaeng: held near a name, P0', () => {
  it('holds a hotel near a name', () => {
    const r = filterText('Which hotel is Bang Chan in tonight?', ctx());
    expect(r).toMatchObject({ verdict: 'hold', category: 'sasaeng', rule: 'R3', priority: 'P0' });
  });
  // AUTOMOD-1 (regles 4.4, resultats annex B): a hotel in an MV is not a hotel stay; the word needs a where or when cue. This case held before.
  it('lets the hotel set of an MV through, and holds a hotel with a time', () => {
    expect(filterText('The hotel set in the new Stray Kids MV is so pretty.', ctx()).verdict).toBe('pass');
    expect(filterText('Stray Kids hotel tomorrow', ctx())).toMatchObject({ verdict: 'hold', category: 'sasaeng', priority: 'P0' });
  });
  it('holds a flight number near a name, not a year or a group name', () => {
    expect(filterText('Felix is on KE 123 landing at 5', ctx()).category).toBe('sasaeng');
    expect(filterText('Felix 2023 was a good year', ctx()).verdict).toBe('pass');
    expect(filterText('Felix and NCT 127 again', ctx({ names: [...NAMES, 'NCT 127'] })).verdict).toBe('pass');
  });
  it('holds a Korean plate near a name', () => {
    expect(filterText('필릭스 차 번호 12가 3456', ctx()).category).toBe('sasaeng');
  });
  it('beats private life when both fire, and the priority is the most urgent', () => {
    const r = filterText('Felix dating someone, lives in an apartment', ctx());
    expect(r.category).toBe('sasaeng');
    expect(r.hits.map((h) => h.category)).toEqual(['sasaeng', 'private_life']);
  });
});

describe('R4 sexual content about idols: blocked near a name', () => {
  it('blocks "Felix x reader smut"', () => {
    const r = filterText('Felix x reader smut', ctx());
    expect(r).toMatchObject({ verdict: 'block', category: 'sexual_idol', rule: 'R4', priority: null, message: FILTER_MESSAGES.blockedTerm });
  });
  it('lets the word through far from a name', () => {
    expect(filterText('this lemon cake is great', ctx()).verdict).toBe('pass');
  });
});

describe('R1 abuse: blocked, disguises normalised', () => {
  it('blocks a slur', () => {
    const r = filterText('whoever voted for that is a bitch', ctx());
    expect(r).toMatchObject({ verdict: 'block', category: 'abuse', rule: 'R1', priority: null, message: FILTER_MESSAGES.blockedTerm });
  });
  it('sees through spaced letters, leetspeak, zero-width characters and zalgo', () => {
    expect(filterText('you are a b1tch', ctx()).category).toBe('abuse');
    expect(filterText('F U C K this', ctx()).category).toBe('abuse');
    expect(filterText(`what a b${ZW}itch`, ctx()).category).toBe('abuse');
    expect(filterText(`f${COMBINING}uck off`, ctx()).category).toBe('abuse');
    expect(filterText('씨 발', ctx()).category).toBe('abuse');
  });
  it('gives the span of the word in the original text', () => {
    const text = 'oh you b1tch';
    const r = filterText(text, ctx());
    expect(text.slice(r.spans[0]!.start, r.spans[0]!.end)).toBe('b1tch');
  });
  it('does not cut normal words (Scunthorpe, class, Sexy Love)', () => {
    expect(filterText('classic assassin class in Scunthorpe', ctx()).verdict).toBe('pass');
  });
  it('a flag row publishes and queues at P1', () => {
    const t = buildTermSet([{ term: 'meh', action: 'flag' }]);
    const r = filterText('that was meh', ctx({ terms: t }));
    expect(r).toMatchObject({ verdict: 'flag', category: 'abuse', priority: 'P1', message: null });
  });
});

describe('R6 contact details: blocked for everyone', () => {
  const contact = [
    'add me on insta, same name',
    'my email is jae.new@example.com',
    'mail me jae.new at gmail dot com',
    '010-1234-5678',
    'call +33 6 12 34 56 78',
    '06 12 34 56 78 pls',
    '(415) 555-1234',
    'discord.gg/abcdef',
    'https://t.me/jaenew',
    'insta: jae_new',
    'ig @jae_new',
    'kakao id jae123',
    '카톡 아이디 알려줘',
  ];
  for (const text of contact) {
    it(`blocks "${text}"`, () => {
      const r = filterText(text, ctx({ tier: 'staff' }));
      expect(r).toMatchObject({ verdict: 'block', category: 'contact', rule: 'R6', message: FILTER_MESSAGES.contact });
      expect(r.repeat).toEqual({ hits: 3, hours: 24, priority: 'P1' });
    });
  }
  it('flags a bare "dm me" (F5x, brief F4 table: was a block)', () => {
    expect(filterText('dm me', ctx({ tier: 'staff' }))).toMatchObject({ verdict: 'flag', category: 'contact' });
  });
  it('the span is the pattern in the original text', () => {
    const text = 'anyone want to chat more? add me on insta, same name';
    const r = filterText(text, ctx());
    expect(text.slice(r.spans[0]!.start, r.spans[0]!.end)).toContain('add me');
  });
  it('lets numbers and dates through', () => {
    for (const t of ['10/10 and 8/10', '2019 2020 2021 were great', 'order 7 of 12', 'Ep 12 airs at 20:30']) {
      expect(filterText(t, ctx()).verdict, t).toBe('pass');
    }
  });
});

describe('R7 links: the list, new members, lookalikes', () => {
  it('refuses a link off the list with the board message', () => {
    const r = filterText('Full stage here: stagez.example/maniac', ctx());
    expect(r).toMatchObject({ verdict: 'block', category: 'link', rule: 'R7', message: FILTER_MESSAGES.linkNotListed });
  });
  it('refuses any link from a new member', () => {
    const r = filterText('https://kpopquiz.org/quiz/1', ctx({ tier: 'new' }));
    expect(r).toMatchObject({ verdict: 'block', category: 'link', reason: 'link_new_member', message: FILTER_MESSAGES.linkNewMember });
  });
  it('refuses lookalikes and credentials tricks', () => {
    for (const t of [
      'https://kpopquiz.org.evil.com/x',
      'https://evilkpopquiz.org/x',
      'https://spotify.com/x',
      'evil.com/?u=youtube.com',
      'http://127.0.0.1/x',
      'visit stagez[.]example/x',
      'go to shop dot com',
      'see FTP://files.example/x',
    ]) {
      expect(filterText(t, ctx()).category, t).toBe('link');
    }
  });
  it('refuses the credentials trick (read as an address)', () => {
    expect(filterText('https://kpopquiz.org@evil.com/x', ctx()).verdict).toBe('block');
  });
  it('honours the console list per site', () => {
    const allow = [{ domain: 'namu.wiki', site: 'kpop' as const }, { domain: 'anilist.co', site: 'anime' as const }];
    expect(filterText('https://namu.wiki/w/x', ctx({ linkAllow: allow })).verdict).toBe('pass');
    expect(filterText('https://anilist.co/anime/1', ctx({ linkAllow: allow })).category).toBe('link');
    expect(filterText('https://anilist.co/anime/1', ctx({ site: 'anime', linkAllow: allow })).verdict).toBe('pass');
  });
  it('a GIF alt text takes no link and no mention', () => {
    expect(filterText('see https://kpopquiz.org', ctx({ channel: 'gif_alt' })).reason).toBe('link_in_alt');
    expect(filterText('so happy @jae', ctx({ channel: 'gif_alt' })).reason).toBe('spam_mentions');
  });
});

describe('R9 spam', () => {
  it('flags a run and shouting, blocks three links, a mention flood and a repeat', () => {
    // AUTOMOD-1: shouting and runs are a flag (a fan's excitement), and a wall of capitals is needed.
    expect(filterText('aaaaaaaaaaaaa', ctx())).toMatchObject({ verdict: 'flag', reason: 'spam_run' });
    const wall = 'STAN STRAY KIDS FOREVER AND EVER AMEN SEE YOU AT THE CONCERT TOMORROW NIGHT';
    expect(filterText(wall, ctx())).toMatchObject({ verdict: 'flag', reason: 'spam_caps' });
    expect(filterText('STAN STRAY KIDS FOREVER AND EVER AMEN', ctx()).verdict).toBe('pass');
    expect(filterText('https://youtube.com/a https://youtube.com/b https://youtube.com/c', ctx()).reason).toBe('spam_links');
    expect(filterText('@aa1 @bb2 @cc3 @dd4 hello', ctx()).reason).toBe('spam_mentions');
    expect(filterText('@aa1 @bb2 @cc3 hello', ctx()).verdict).toBe('pass');
    expect(filterText('@aa1 @bb2 hello', ctx({ tier: 'new' })).reason).toBe('spam_mentions');
    const key = duplicateKey('Hello there!!');
    expect(filterText('hello   THERE', ctx({ recentKeys: [key] })).reason).toBe('spam_duplicate');
    expect(filterText('hello   THERE', ctx({ recentKeys: [key] })).repeat).toEqual({ hits: 2, hours: 24, priority: 'P2' });
  });
  it('lets Korean laughter and short shouting through', () => {
    expect(filterText('ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ', ctx()).verdict).toBe('pass');
    expect(filterText('WOW SO GOOD', ctx()).verdict).toBe('pass');
  });
  it('a staff member may mention 10', () => {
    const t = Array.from({ length: 10 }, (_, i) => `@user${i}`).join(' ');
    expect(filterText(t, ctx({ tier: 'staff' })).verdict).toBe('pass');
  });
});

describe('care: self-harm', () => {
  it('publishes with the care card, P0', () => {
    const r = filterText('I just want to die tonight', ctx());
    expect(r).toMatchObject({ verdict: 'care', category: 'self_harm', rule: null, priority: 'P0', care: true, message: CARE_CARD.text });
  });
  it('catches FR, ES, ID and KO', () => {
    for (const t of ['je veux mourir', 'quiero morir', 'ingin mati rasanya', '죽고 싶어', '자살하고 싶다']) {
      expect(filterText(t, ctx()).care, t).toBe(true);
    }
  });
  it('shows the card even when the text is refused, and holds at P0 when held', () => {
    const blocked = filterText('fuck I want to die', ctx());
    expect(blocked).toMatchObject({ verdict: 'block', category: 'abuse', care: true });
    const held = filterText('Felix dating someone and I want to die', ctx());
    expect(held).toMatchObject({ verdict: 'hold', category: 'private_life', care: true, priority: 'P0' });
  });
  it('works in the staff room too', () => {
    expect(filterText('I want to die', ctx({ channel: 'mod' })).care).toBe(true);
  });
});

describe('R7 lyrics: flag, published, P3', () => {
  const lines = ['I walk the line all night', 'You know I never stop', 'Hold on to the fire now', 'Nothing can break us down'].join('\n');
  it('flags four lines when a title is in the text', () => {
    const r = filterText(`Maniac\n${lines}`, ctx());
    expect(r).toMatchObject({ verdict: 'flag', category: 'lyrics', rule: 'R7', priority: 'P3', message: null });
  });
  it('flags with the title only nearby', () => {
    expect(filterText(lines, ctx({ nearbyText: 'The new Maniac stage' })).category).toBe('lyrics');
  });
  it('needs a title, four lines, and sentence-like lines', () => {
    expect(filterText(lines, ctx()).verdict).toBe('pass');
    expect(filterText(`Maniac\n${lines.split('\n').slice(0, 3).join('\n')}`, ctx()).verdict).toBe('pass');
    expect(filterText('Maniac\nBack Door\nGod\'s Menu\nS-Class\nCase 143', ctx()).verdict).toBe('pass');
  });
});

describe('the staff room', () => {
  it('lets staff quote what they moderate, but never contact details', () => {
    expect(filterText('the reported message says Felix is dating someone', ctx({ channel: 'mod' })).verdict).toBe('pass');
    expect(filterText('she wrote: you bitch', ctx({ channel: 'mod' })).verdict).toBe('pass');
    expect(filterText('my insta is jae_new', ctx({ channel: 'mod' })).category).toBe('contact');
  });
});

describe('precedence and shape', () => {
  it('block beats hold beats care beats flag', () => {
    const r = filterText('add me on insta, Felix dating someone', ctx());
    expect(r.hits.map((h) => h.category)).toEqual(['contact', 'private_life']);
    expect(r.verdict).toBe('block');
    expect(r.priority).toBeNull();
  });
  it('pass is a full, empty result', () => {
    expect(filterText('   ', ctx())).toMatchObject({ verdict: 'pass', category: null, rule: null, priority: null, message: null, care: false, hits: [] });
  });
  it('uses the console rows, not hidden defaults: a removed term no longer fires', () => {
    const rows = buildTermSet(ABUSE, []).rows;
    expect(rows).toEqual([]);
    expect(filterText('Is Felix dating someone?', ctx({ terms: buildTermSet(ABUSE, []) })).verdict).toBe('pass');
  });
  it('a row can be set to apply anywhere', () => {
    const t = buildTermSet(ABUSE, [{ term: 'scandal', lang: 'EN', category: 'private_life', action: 'hold', nearName: false }]);
    expect(filterText('what a scandal', ctx({ terms: t })).category).toBe('private_life');
  });
});

const gctx = (over: Partial<GifFilterContext> = {}): GifFilterContext => ({ site: 'kpop', terms: TERMS, names: NAMES, titles: TITLES, ...over });

describe('GIF search words', () => {
  const pass = ['happy', 'stray kids dance', 'hotel del luna', 'airport song', 'thank you', 'felix laugh', 'LOL', '행복', 'lemon', 'hype', 'love', 'sad'];
  for (const q of pass) it(`"${q}" passes`, () => expect(filterGifQuery(q, gctx()).verdict).toBe('pass'));

  const caught = ['Felix dating', 'Bang Chan hotel', 'nsfw', 'porn', 'discord.gg', '010-1234-5678', 'add me', 'f u c k', 'x reader', 'Felix lemon'];
  for (const q of caught) {
    it(`"${q}" is blocked`, () => {
      const r = filterGifQuery(q, gctx());
      expect(r.verdict).toBe('block');
      expect(r.message).toBe(FILTER_MESSAGES.gifTermBlocked);
      expect(r.priority).toBeNull();
    });
  }
  it('"kill myself" answers care', () => {
    expect(filterGifQuery('kill myself', gctx())).toMatchObject({ verdict: 'care', care: true, message: CARE_CARD.text });
  });
  it('a care word with a slur is a block that still carries care', () => {
    expect(filterGifQuery('fuck want to die', gctx())).toMatchObject({ verdict: 'block', care: true });
  });
  it('blocked search words of the console apply', () => {
    const words = ['cringe edit'];
    const r = filterGifQuery('best cringe edit ever', gctx({ blockedWords: words }));
    expect(r).toMatchObject({ verdict: 'block', category: 'gif_term' });
    expect(filterGifQuery('best edit ever', gctx({ blockedWords: words })).verdict).toBe('pass');
  });
});

describe('GIF results (title and tags)', () => {
  it('keeps a clean item', () => {
    expect(filterGifMeta({ title: 'Felix laughing', tags: ['happy', 'laugh'] }, gctx()).verdict).toBe('pass');
  });
  it('drops on a bad title or a bad tag', () => {
    expect(filterGifMeta({ title: 'Felix hotel room' }, gctx()).verdict).toBe('block');
    expect(filterGifMeta({ title: 'fine', tags: ['nsfw'] }, gctx()).verdict).toBe('block');
    expect(filterGifMeta({ title: 'fine', tags: ['suicide'] }, gctx()).verdict).toBe('block');
    expect(filterGifMeta({ title: 'fine', alt: 'a b1tch' }, gctx()).verdict).toBe('block');
  });
  it('tags do not make a proximity across their edges', () => {
    expect(filterGifMeta({ title: 'Felix', tags: ['dating sim'] }, gctx()).verdict).toBe('pass');
  });
});
