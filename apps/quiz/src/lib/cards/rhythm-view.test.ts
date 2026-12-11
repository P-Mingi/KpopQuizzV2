// CARDS-UPGRADE-1 lane C: the pure views of the rhythm screens. Every instant and zone is pinned by the test; no birth date, no real nickname.
import { describe, expect, it } from 'vitest';

import { UPGRADE_COPY, WELCOME_GIFTS } from '@/lib/kpopcards/upgrade-contract';

import {
  INVITE_WORDS, filterGroups, fullArtChip, fullArtLine, giftText, groupChangeText, inviteCodeOk, inviteCounters, localWhen, nextRows, openAllCount, openAllLabel,
  shareImagePath, shareable, starterLine, starterState, timerLine, waitResult, waitSecondsLeft, waitView, welcomeDots, welcomeLine,
} from './rhythm-view';

import type { MyGroupMini, NextPack, StarterGoal, WelcomeMini } from '@/lib/kpopcards/upgrade-contract';

const NOW = Date.parse('2026-12-09T15:00:00Z');
const BAD = /[\u2014\u2013\u2026]/;
const gift = (d: number) => WELCOME_GIFTS[d - 1]!;
const w = (o: Partial<WelcomeMini>): WelcomeMini => ({ claimed: 0, readyNow: false, next: gift(1), done: false, ...o });
const starter = (o: Partial<StarterGoal>): StarterGoal => ({ owned: 0, total: 6, done: false, claimed: false, rewardPacks: 2, missing: [], ...o });

describe('the Full Art counter (decision 4)', () => {
  it('uses the spec text, singular for the next pack, nothing while no Full Art is in packs', () => {
    expect(fullArtLine({ since: 40, left: 60, every: 100, pick: 'random' })).toBe(UPGRADE_COPY.fullArtIn.replace('{n}', '60'));
    expect(fullArtLine({ since: 99, left: 1, every: 100, pick: 'wish' })).toBe('Full Art guaranteed in 1 pack');
    expect(fullArtLine({ since: 0, left: null, every: 100, pick: null })).toBeNull();
    expect(fullArtLine(undefined)).toBeNull();
    expect(fullArtChip({ since: 10, left: 90, every: 100, pick: 'missing' })).toEqual({ big: '90 packs', small: 'to a sure Full Art' });
    expect(fullArtChip({ since: 99, left: 1, every: 100, pick: 'missing' })?.big).toBe('Next pack');
  });
});

describe('Open all from 2 packs', () => {
  it('opens 2 to 5, says "Open 5" above five, and is absent below 2', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 40].map(openAllCount)).toEqual([null, null, 2, 3, 4, 5, 5, 5]);
    expect([1, 2, 4, 5, 6].map(openAllLabel)).toEqual([null, 'Open all (2)', 'Open all (4)', 'Open all (5)', 'Open 5']);
  });
});

describe('times in the player\'s own clock', () => {
  it('Today, Tomorrow, then the weekday, in the zone given', () => {
    expect(localWhen(Date.parse('2026-12-09T22:30:00Z'), NOW, 'America/Chicago')).toBe('Today 16:30');
    expect(localWhen(Date.parse('2026-12-10T06:00:00Z'), NOW, 'America/Chicago')).toBe('Tomorrow 00:00');
    expect(localWhen(Date.parse('2026-12-10T10:00:00Z'), NOW, 'Europe/Paris')).toBe('Tomorrow 11:00');
    expect(localWhen(Date.parse('2026-12-12T10:00:00Z'), NOW, 'Europe/Paris')).toBe('Saturday 11:00');
  });
});

describe('the one timer line of the phone lobby', () => {
  const base = { nextMs: 541_000, resetTime: '17:00', stock: 3, cap: 5, full: false, rested: false };
  it('says one short thing', () => {
    expect(timerLine(base)).toBe('Next pack in 9:01');
    expect(timerLine({ ...base, full: true, stock: 5 })).toBe('Stack full, 5 of 5');
    expect(timerLine({ ...base, rested: true })).toBe('Back at 17:00, your time');
    expect(timerLine({ ...base, rested: true, resetTime: null })).toBe('Back later today');
    expect(timerLine({ ...base, nextMs: null })).toBe('3 of 5 packs ready');
  });
});

describe('"Your next packs"', () => {
  const next: NextPack[] = [
    { kind: 'daily', at: null, packs: 1 },
    { kind: 'group', at: '2026-12-10T05:00:00Z', packs: 1 },
    { kind: 'timer', at: '2026-12-09T15:10:00Z', packs: 1 },
    { kind: 'full', at: '2026-12-09T17:00:00Z', packs: 5 },
    { kind: 'bonus', at: null, packs: 2 },
  ];
  it('keeps the server order, names the group pack, and sets Open only on what is ready', () => {
    const rows = nextRows(next, NOW, 'Europe/Paris', 'ZETA');
    expect(rows.map((r) => r.key)).toEqual(['daily', 'group', 'timer', 'full', 'bonus']);
    expect(rows[0]).toMatchObject({ title: 'Pack of the day', when: 'Ready now', ready: true, href: 'daily' });
    expect(rows[1]).toMatchObject({ title: 'ZETA pack', when: 'Tomorrow 06:00', ready: false, href: null });
    expect(rows[2]).toMatchObject({ when: 'Today 16:10', href: null });
    expect(rows[3]).toMatchObject({ title: 'Stack full again', packs: 5, href: null });
    expect(rows[4]).toMatchObject({ title: 'Bonus pack', ready: true, href: 'bonus' });
    expect(nextRows(next, NOW, 'Europe/Paris', null)[1]!.title).toBe('Your group pack');
  });
  it('a time already passed is ready now', () => {
    expect(nextRows([{ kind: 'timer', at: '2026-12-09T14:00:00Z', packs: 1 }], NOW, 'Europe/Paris', null)[0]!.ready).toBe(true);
  });
});

describe('the welcome week', () => {
  it('the gifts read as plain words', () => {
    expect(WELCOME_GIFTS.map(giftText)).toEqual(['2 packs', '2 packs', '50 shards', '3 packs', '100 shards', '3 packs', '5 packs and 100 shards']);
    expect(giftText({ day: 1, packs: 1, shards: 0 })).toBe('1 pack');
  });
  it('between two gifts it is the spec line; a ready gift says so; the end says nothing', () => {
    expect(welcomeLine(w({ claimed: 3, next: gift(4) }))).toBe('Day 3 of 7. Come back any day for gift 4.');
    expect(welcomeLine(w({ claimed: 2, readyNow: true, next: gift(3) }))).toBe('Gift 3 of 7 is ready: 50 shards.');
    expect(welcomeLine(w({ claimed: 0 }))).toBe('Your welcome gifts start with your first day here.');
    expect(welcomeLine(w({ claimed: 7, done: true, next: null }))).toBeNull();
  });
  it('seven dots: taken, the ready one, the rest', () => {
    expect(welcomeDots(w({ claimed: 2, readyNow: true }))).toEqual(['done', 'done', 'now', 'next', 'next', 'next', 'next']);
    expect(welcomeDots(w({ claimed: 2, readyNow: false }))).toEqual(['done', 'done', 'next', 'next', 'next', 'next', 'next']);
  });
});

describe('My group', () => {
  it('the starter line is the spec text', () => {
    expect(starterLine(starter({ owned: 3 }))).toBe('Starter set: 3 of 6. Finish it for 2 packs.');
    expect(starterState(starter({}))).toBe('going');
    expect(starterState(starter({ done: true }))).toBe('claim');
    expect(starterState(starter({ done: true, claimed: true }))).toBe('claimed');
  });
  it('the change line only while the 7 days run, in the player\'s zone', () => {
    const g = (changeFrom: string | null): Pick<MyGroupMini, 'changeFrom'> => ({ changeFrom });
    expect(groupChangeText(g(null), NOW, 'Europe/Paris')).toBeNull();
    expect(groupChangeText(g('2026-12-09T14:00:00Z'), NOW, 'Europe/Paris')).toBeNull();
    expect(groupChangeText(g('2026-12-14T23:00:00Z'), NOW, 'Europe/Paris')).toBe('You can change your group on Tuesday 15 December.');
  });
  it('the picker filters by name, case and accents folded', () => {
    const o = [{ name: 'Alpha' }, { name: 'Zeta Pop' }, { name: 'Café Crew' }];
    expect(filterGroups(o, '').length).toBe(3);
    expect(filterGroups(o, ' ZETA ').map((x) => x.name)).toEqual(['Zeta Pop']);
    expect(filterGroups(o, 'cafe').map((x) => x.name)).toEqual(['Café Crew']);
    expect(filterGroups(o, 'none')).toEqual([]);
  });
});

describe('Play while you wait', () => {
  it('shows only for a player who owns a card with a photo, and says what is left', () => {
    expect(waitView(null)).toEqual({ show: false });
    expect(waitView({ left: 3, perDay: 3, reward: 5, canPlay: false })).toEqual({ show: false });
    const v = waitView({ left: 2, perDay: 3, reward: 5, canPlay: true });
    expect(v).toMatchObject({ show: true, left: 2, label: 'Play while you wait' });
    expect((v as { sub: string }).sub).toBe('Guess the idol on one of your cards. 2 of 3 left today, +5 shards a win.');
    expect((waitView({ left: 0, perDay: 3, reward: 5, canPlay: true }) as { sub: string }).sub).toBe('You played 3 rounds today. More tomorrow.');
  });
  it('the seconds left stop at 0 and at 10', () => {
    expect(waitSecondsLeft('2026-12-09T15:00:07.200Z', NOW)).toBe(8);
    expect(waitSecondsLeft('2026-12-09T14:59:00Z', NOW)).toBe(0);
    expect(waitSecondsLeft('2026-12-09T15:05:00Z', NOW)).toBe(10);
  });
  it('the result lines', () => {
    expect(waitResult({ won: true, late: false, shards: 5, answer: { name: 'ALPHA' } })).toBe('Right! It is ALPHA. +5 shards.');
    expect(waitResult({ won: false, late: true, shards: 0, answer: { name: 'ALPHA' } })).toBe('Time is up. It was ALPHA.');
    expect(waitResult({ won: false, late: false, shards: 0, answer: { name: 'ALPHA' } })).toBe('Not this time. It was ALPHA.');
  });
});

describe('invites and the share image', () => {
  it('a code is 8 characters of Crockford base 32', () => {
    expect(inviteCodeOk('7K2M9QXA')).toBe(true);
    for (const bad of ['7k2m9qxa', '7K2M9QX', '7K2M9QXAA', '7K2M9QXI', '7K2M9QXO', '7K2M9QXL', '7K2M9QXU', '']) expect(inviteCodeOk(bad)).toBe(false);
  });
  it('the counters', () => {
    expect(inviteCounters({ friends: 4, friendCap: 100, rewarded: 2, rewardCap: 10 })).toBe('4 of 100 friends. 2 of 10 bonus packs earned.');
  });
  it('only Gold and Full Art are shared; the path carries the number and the format', () => {
    expect((['std', 'stage', 'holo', 'era', 'gold', 'full'] as const).filter(shareable)).toEqual(['gold', 'full']);
    expect(shareImagePath(42)).toBe('/api/cards/share/42?f=story');
    expect(shareImagePath(42, 'og')).toBe('/api/cards/share/42?f=og');
  });
});

describe('the words carry no dash, ellipsis or emoji', () => {
  it('every text of the module', () => {
    const texts = [
      ...Object.values(INVITE_WORDS), fullArtLine({ since: 1, left: 9, every: 100, pick: null }) ?? '', openAllLabel(3) ?? '', timerLine({ full: false, rested: true, nextMs: null, resetTime: null, stock: 0, cap: 5 }),
      welcomeLine(w({ claimed: 3 })) ?? '', welcomeLine(w({ readyNow: true })) ?? '', starterLine(starter({})), ...WELCOME_GIFTS.map(giftText),
      (waitView({ left: 1, perDay: 3, reward: 5, canPlay: true }) as { sub: string }).sub, waitResult({ won: true, late: false, shards: 5, answer: { name: 'A' } }),
      ...nextRows([{ kind: 'timer', at: '2026-12-09T16:00:00Z', packs: 2 }], NOW, 'Europe/Paris', null).flatMap((r) => [r.title, r.when]),
    ];
    for (const t of texts) { expect(t).not.toMatch(BAD); expect(t).not.toMatch(/\p{Extended_Pictographic}/u); }
  });
  it('no pressure word anywhere in the lot\'s lobby texts', () => {
    const all = [...Object.values(INVITE_WORDS), UPGRADE_COPY.welcomeDay, UPGRADE_COPY.nextPacks, UPGRADE_COPY.playWhileYouWait, UPGRADE_COPY.inviteLine, UPGRADE_COPY.starter].join(' ').toLowerCase();
    for (const w of ['last chance', 'hurry', 'expires', 'running out', 'lose your streak', 'don\'t miss', 'only today', 'act now']) expect(all).not.toContain(w);
  });
});
