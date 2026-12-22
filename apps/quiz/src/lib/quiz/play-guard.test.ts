import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRateLimiter } from '@/lib/duel/rate-limit';
import { MIN_SECONDS_PER_QUESTION, PLAY_WINDOW_MS, PLAYS_PER_IP, PLAYS_PER_PLAYER, allowPlay, playKey, plausibleHofRow, plausibleTime, resetIpSaltWarning, warnMissingIpSalt } from './play-guard';

const ANON = '3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f';

describe('KQ-FIX-1 P6, the play limits', () => {
  it('the numbers', () => {
    expect(PLAYS_PER_PLAYER).toBe(30);
    expect(PLAY_WINDOW_MS).toBe(600_000);
    expect(PLAYS_PER_IP).toBe(300);
    expect(MIN_SECONDS_PER_QUESTION).toBe(1);
  });
  it('keys a signed-in player by id, a guest by a valid anon_id, else none', () => {
    expect(playKey('user-1', ANON)).toBe('u:user-1');
    expect(playKey(null, ANON)).toBe(`a:${ANON}`);
    expect(playKey(null, 'not-a-uuid')).toBeNull();
    expect(playKey(null, undefined)).toBeNull();
  });
  it('30 plays in 10 minutes pass, the 31st is refused, and the window resets', () => {
    let t = 0;
    const lim = { player: createRateLimiter({ limit: 30, windowMs: PLAY_WINDOW_MS, now: () => t }), ip: createRateLimiter({ limit: 300, windowMs: PLAY_WINDOW_MS, now: () => t }) };
    for (let i = 0; i < 30; i++) expect(allowPlay(`a:${ANON}`, 'ip-1', lim)).toBe(true);
    expect(allowPlay(`a:${ANON}`, 'ip-1', lim)).toBe(false);
    expect(allowPlay('a:other', 'ip-1', lim)).toBe(true);
    t += PLAY_WINDOW_MS;
    expect(allowPlay(`a:${ANON}`, 'ip-1', lim)).toBe(true);
  });
  it('the address cap stops many keys behind one address', () => {
    const t = 0;
    const lim = { player: createRateLimiter({ limit: 30, windowMs: PLAY_WINDOW_MS, now: () => t }), ip: createRateLimiter({ limit: 300, windowMs: PLAY_WINDOW_MS, now: () => t }) };
    for (let i = 0; i < 300; i++) expect(allowPlay(`a:k${i}`, 'ip-1', lim)).toBe(true);
    expect(allowPlay('a:new', 'ip-1', lim)).toBe(false);
    expect(allowPlay('a:new', 'ip-2', lim)).toBe(true);
  });
  it('no key and no address: nothing to count, the play passes', () => {
    expect(allowPlay(null, null)).toBe(true);
  });
});

describe('KQ-FIX-1 P6, plausible times', () => {
  it('under 1 second per question the time is null; the play still counts elsewhere', () => {
    expect(plausibleTime(9, 10)).toBeNull();
    expect(plausibleTime(0, 10)).toBeNull();
    expect(plausibleTime(10, 10)).toBe(10);
    expect(plausibleTime(80, 10)).toBe(80);
  });
  it('a missing or broken time stays null', () => {
    expect(plausibleTime(null, 10)).toBeNull();
    expect(plausibleTime(undefined, 10)).toBeNull();
    expect(plausibleTime(-5, 10)).toBeNull();
    expect(plausibleTime(Number.NaN, 10)).toBeNull();
    expect(plausibleTime(30, 0)).toBeNull();
  });
  it('the hall of fame keeps rows with a plausible time only', () => {
    expect(plausibleHofRow({ time_taken_seconds: 2, total_questions: 10 })).toBe(false);
    expect(plausibleHofRow({ time_taken_seconds: null, total_questions: 10 })).toBe(false);
    expect(plausibleHofRow({ time_taken_seconds: 41, total_questions: 10 })).toBe(true);
  });
});

describe('KQ1-06, a missing NET_IP_HASH_SALT is said in the logs', () => {
  beforeEach(() => resetIpSaltWarning());

  it('production without the salt: one warning per instance, with no salt value and no address', () => {
    const warn = vi.fn();
    expect(warnMissingIpSalt({ NODE_ENV: 'production' }, warn)).toBe(true);
    expect(warnMissingIpSalt({ NODE_ENV: 'production', NET_IP_HASH_SALT: '   ' }, warn)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    const msg = String(warn.mock.calls[0]![0]);
    expect(msg).toContain('NET_IP_HASH_SALT');
    expect(msg).toContain('per-address');
    expect(msg).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });

  it('a blank salt counts as missing; a set salt, or a development run, says nothing', () => {
    const warn = vi.fn();
    expect(warnMissingIpSalt({ NODE_ENV: 'production', NET_IP_HASH_SALT: '' }, warn)).toBe(true);
    resetIpSaltWarning();
    expect(warnMissingIpSalt({ NODE_ENV: 'production', NET_IP_HASH_SALT: 'a-real-salt' }, warn)).toBe(false);
    expect(warnMissingIpSalt({ NODE_ENV: 'development' }, warn)).toBe(false);
    expect(warnMissingIpSalt({}, warn)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('with the real environment and the variable unset, console.warn is called once', () => {
    const saved = { salt: process.env.NET_IP_HASH_SALT, node: process.env.NODE_ENV };
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      delete process.env.NET_IP_HASH_SALT;
      vi.stubEnv('NODE_ENV', 'production');
      expect(warnMissingIpSalt()).toBe(true);
      expect(warnMissingIpSalt()).toBe(false);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      vi.unstubAllEnvs();
      if (saved.salt !== undefined) process.env.NET_IP_HASH_SALT = saved.salt;
    }
  });
});
