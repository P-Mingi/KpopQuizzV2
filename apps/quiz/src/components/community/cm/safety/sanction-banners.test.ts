import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { BANNED_CHARS, html, textOf } from './safety-fixtures';
import { KickNote, LiftedNote, MuteBanner, SanctionBannerView, SpaceBanNotice, CommunityBanNotice } from './sanction-banners';
import { bannerKind, kickText, liftedText, mostRestrictive, sanctionBanner } from './sanction-model';
import { wordsRemaining } from './time';

import type { CmSanctionView } from '@/lib/community/contract.types';

const NOW = Date.parse('2026-11-23T17:40:00.000Z');
const CTX = { spaceLabel: 'STAY space', now: NOW, timeZone: 'UTC' };
const mute: CmSanctionView = { scope: 'space', space_id: 1, kind: 'mute', ends_at: '2026-11-23T18:40:00.000Z', notice_id: 123, rule: 'R5' };

describe('S22 sanctionBanner view model', () => {
  it('1 and 3 muted, timed: time of the day, remaining time, rule, notice and appeal links', () => {
    const b = sanctionBanner(mute, CTX);
    expect(b.kind).toBe('mute');
    expect(b.text).toBe('You are muted in STAY space until 18:40 (1 hour). Rule R5: no fan wars.');
    expect(b.time).toEqual({ iso: '2026-11-23T18:40:00.000Z', label: '18:40', format: 'time' });
    expect(b.noticeHref).toBe('/community/notices/123');
    expect(b.appealHref).toBe('/community/notices/123#appeal');
    expect(b.endsAtMs).toBe(Date.parse('2026-11-23T18:40:00.000Z'));
  });
  it('a mute that ends on another day names the day; the time follows the reader zone', () => {
    const b = sanctionBanner({ ...mute, ends_at: '2026-11-24T17:40:00.000Z' }, CTX);
    expect(b.text).toBe('You are muted in STAY space until 24 Nov, 17:40 (24 hours). Rule R5: no fan wars.');
    const paris = sanctionBanner(mute, { ...CTX, timeZone: 'Europe/Paris' });
    expect(paris.time?.label).toBe('19:40');
  });
  it('2 and 6 space ban: timed with the date, permanent with the word, always "You can still read posts."', () => {
    const timed = sanctionBanner({ scope: 'space', space_id: 1, kind: 'ban', ends_at: '2026-12-12T09:00:00.000Z', notice_id: 9, rule: null }, CTX);
    expect(timed.text).toBe('You cannot take part in STAY space until 12 Dec 2026. You can still read posts.');
    expect(timed.appealHref).toBe('/community/notices/9#appeal');
    const perm = sanctionBanner({ scope: 'space', space_id: 1, kind: 'ban', ends_at: null, notice_id: 9, rule: 'R3' }, CTX);
    expect(perm.permanent).toBe(true);
    expect(perm.text).toBe('You cannot take part in STAY space. This ban is permanent. Rule R3: nothing sasaeng. You can still read posts.');
    expect(perm.time).toBeNull();
    expect(perm.endsAtMs).toBeNull();
  });
  it('7 and 8 community suspended: timed and permanent wording, play a quiz only for the timed one', () => {
    const timed = sanctionBanner({ scope: 'community', space_id: null, kind: 'ban', ends_at: '2026-12-22T09:00:00.000Z', notice_id: 4, rule: null }, CTX);
    expect(timed.text).toBe('Your community access is suspended until 22 Dec 2026. Every space is read-only for you on kpopquiz.org, OtakuQuiz and the hub. Quizzes and daily games still work.');
    expect(timed.playQuiz).toBe(true);
    expect(timed.appealHref).toBeNull();
    expect(timed.noticeHref).toBe('/community/notices/4');
    const perm = sanctionBanner({ scope: 'community', space_id: null, kind: 'ban', ends_at: null, notice_id: 4, rule: null }, CTX);
    expect(perm.text).toBe('Your community access is suspended. This is permanent. You can appeal for 6 months from the notice.');
    expect(perm.playQuiz).toBe(false);
  });
  it('a community mute and an age hold', () => {
    expect(sanctionBanner({ scope: 'community', space_id: null, kind: 'mute', ends_at: '2026-11-23T18:40:00.000Z', notice_id: 5, rule: 'R1' }, CTX).text).toBe('You are muted in every space until 18:40 (1 hour). Rule R1: be kind.');
    const hold = sanctionBanner({ scope: 'community', space_id: null, kind: 'age_hold', ends_at: null, notice_id: null, rule: null }, CTX);
    expect(hold.kind).toBe('age_hold');
    expect(hold.noticeHref).toBeNull();
    expect(hold.text).toBe('Your access to the community is paused while we check your age.');
  });
  it('no notice id: no links', () => {
    const b = sanctionBanner({ ...mute, notice_id: null }, CTX);
    expect(b.noticeHref).toBeNull();
    expect(b.appealHref).toBeNull();
  });
  it('4 kick moment and 5 lifted early', () => {
    expect(kickText('mute')).toEqual({ title: 'You were muted by a moderator.', body: 'Your unsent text stays here, it is not sent. The composer turns into the muted line.' });
    expect(liftedText('mute')).toBe('Your mute was lifted.');
    expect(liftedText('space_ban')).toBe('Your ban was lifted.');
  });
  it('the most restrictive sanction of a space comes first', () => {
    const ban: CmSanctionView = { scope: 'space', space_id: 1, kind: 'ban', ends_at: null, notice_id: 2, rule: 'R3' };
    const other: CmSanctionView = { scope: 'space', space_id: 2, kind: 'ban', ends_at: null, notice_id: 3, rule: 'R3' };
    expect(mostRestrictive([mute, ban, other], 1)).toBe(ban);
    expect(mostRestrictive([other], 1)).toBeNull();
    expect(bannerKind(mute)).toBe('mute');
  });
  it('remaining time words round up and never say 0', () => {
    expect(wordsRemaining(1000)).toBe('1 minute');
    expect(wordsRemaining(45 * 60_000)).toBe('45 minutes');
    expect(wordsRemaining(3_600_000)).toBe('1 hour');
    expect(wordsRemaining(23.2 * 3_600_000)).toBe('24 hours');
    expect(wordsRemaining(7 * 86_400_000)).toBe('7 days');
  });
});

describe('S22 banners render', () => {
  it('MuteBanner: a status with the sentence, a <time>, See the notice and Appeal as real links', () => {
    const m = html(createElement(SanctionBannerView, { model: sanctionBanner(mute, CTX), timeZone: 'UTC' }));
    expect(m).toContain('role="status"');
    expect(m).toContain('<time dateTime="2026-11-23T18:40:00.000Z">18:40</time>');
    expect(textOf(m)).toContain('You are muted in STAY space until 18:40 (1 hour). Rule R5: no fan wars.');
    expect(m).toContain('href="/community/notices/123"');
    expect(m).toContain('href="/community/notices/123#appeal"');
    expect(textOf(m)).toContain('See the notice');
    expect(textOf(m)).toContain('Appeal');
    expect(m).toContain('min-h-[44px]');
  });
  it('the three placements render the same banner from a CmSanctionView', () => {
    for (const C of [MuteBanner, SpaceBanNotice, CommunityBanNotice]) {
      const t = textOf(html(createElement(C, { view: mute, spaceLabel: 'STAY space', now: NOW, timeZone: 'UTC' })));
      expect(t).toContain('You are muted in STAY space until 18:40 (1 hour).');
    }
  });
  it('suspended: See the notice and Play a quiz', () => {
    const m = html(createElement(SanctionBannerView, { model: sanctionBanner({ scope: 'community', space_id: null, kind: 'ban', ends_at: '2026-12-22T09:00:00.000Z', notice_id: 4, rule: null }, CTX), timeZone: 'UTC' }));
    expect(textOf(m)).toContain('Play a quiz');
    expect(m).toContain('href="/quizzes"');
    expect(textOf(m)).toContain('See the notice');
  });
  it('LiftedNote and KickNote', () => {
    expect(textOf(html(createElement(LiftedNote, { kind: 'mute' })))).toBe('Your mute was lifted.');
    const k = html(createElement(KickNote, { kind: 'mute' }));
    expect(k).toContain('role="alert"');
    expect(textOf(k)).toContain('You were muted by a moderator.');
    expect(textOf(k)).toContain('Your unsent text stays here, it is not sent.');
  });
  it('no banner writes a dash, an ellipsis or an emoji', () => {
    for (const v of [mute, { ...mute, kind: 'ban' as const, ends_at: null }, { ...mute, scope: 'community' as const, kind: 'ban' as const, ends_at: null }]) expect(sanctionBanner(v, CTX).text).not.toMatch(BANNED_CHARS);
  });
});
