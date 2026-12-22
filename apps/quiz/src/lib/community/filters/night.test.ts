import { describe, expect, it } from 'vitest';

import { DEFAULT_NIGHT_WINDOW, isNight, localMinutes, validNightWindow } from './night';

const utc = (iso: string): number => Date.parse(iso);

describe('isNight: 08:00 to 24:00 Europe/Paris', () => {
  it('winter (UTC+1): the day opens at 07:00 UTC and closes at 23:00 UTC', () => {
    expect(isNight(utc('2026-12-14T06:59:00Z'))).toBe(true);
    expect(isNight(utc('2026-12-14T07:00:00Z'))).toBe(false);
    expect(isNight(utc('2026-12-14T22:59:00Z'))).toBe(false);
    expect(isNight(utc('2026-12-14T23:00:00Z'))).toBe(true);
    expect(isNight(utc('2026-12-14T23:59:00Z'))).toBe(true);
    expect(isNight(utc('2026-12-15T00:30:00Z'))).toBe(true);
  });

  it('summer (UTC+2): the day opens at 06:00 UTC and closes at 22:00 UTC', () => {
    expect(isNight(utc('2026-07-14T05:59:00Z'))).toBe(true);
    expect(isNight(utc('2026-07-14T06:00:00Z'))).toBe(false);
    expect(isNight(utc('2026-07-14T21:59:00Z'))).toBe(false);
    expect(isNight(utc('2026-07-14T22:00:00Z'))).toBe(true);
  });

  it('spring change (29 March 2026, 02:00 becomes 03:00 in Paris): 07:00 UTC is 09:00 local, still day; 05:59 UTC is 07:59, night', () => {
    // the night before the change is on UTC+1: 06:59 UTC is 07:59 local
    expect(isNight(utc('2026-03-28T06:59:00Z'))).toBe(true);
    expect(isNight(utc('2026-03-28T07:00:00Z'))).toBe(false);
    // the day of the change, once on UTC+2: 06:00 UTC is 08:00 local
    expect(isNight(utc('2026-03-29T05:59:00Z'))).toBe(true);
    expect(isNight(utc('2026-03-29T06:00:00Z'))).toBe(false);
    // the gap hour itself (01:00 UTC is 03:00 local): night
    expect(isNight(utc('2026-03-29T01:00:00Z'))).toBe(true);
    // the evening of the change closes at 22:00 UTC
    expect(isNight(utc('2026-03-29T21:59:00Z'))).toBe(false);
    expect(isNight(utc('2026-03-29T22:00:00Z'))).toBe(true);
  });

  it('autumn change (25 October 2026, 03:00 becomes 02:00): both 02:30 are night, the morning opens at 07:00 UTC', () => {
    expect(isNight(utc('2026-10-25T00:30:00Z'))).toBe(true); // 02:30 local, first time
    expect(isNight(utc('2026-10-25T01:30:00Z'))).toBe(true); // 02:30 local, second time
    expect(isNight(utc('2026-10-25T06:59:00Z'))).toBe(true); // 07:59 local (UTC+1 again)
    expect(isNight(utc('2026-10-25T07:00:00Z'))).toBe(false); // 08:00 local
    // the evening before the change is still on UTC+2
    expect(isNight(utc('2026-10-24T21:59:00Z'))).toBe(false);
    expect(isNight(utc('2026-10-24T22:00:00Z'))).toBe(true);
    // and the evening after it is on UTC+1
    expect(isNight(utc('2026-10-25T22:59:00Z'))).toBe(false);
    expect(isNight(utc('2026-10-25T23:00:00Z'))).toBe(true);
  });

  it('takes a Date, a number or an ISO string', () => {
    const iso = '2026-12-14T12:00:00Z';
    expect(isNight(iso)).toBe(false);
    expect(isNight(new Date(iso))).toBe(false);
    expect(isNight(Date.parse(iso))).toBe(false);
  });

  it('reads another window and another zone', () => {
    const w = { day_start: '09:30', day_end: '18:00', tz: 'Asia/Seoul' };
    expect(isNight(utc('2026-12-14T00:29:00Z'), w)).toBe(true); // 09:29 in Seoul
    expect(isNight(utc('2026-12-14T00:30:00Z'), w)).toBe(false);
    expect(isNight(utc('2026-12-14T08:59:00Z'), w)).toBe(false); // 17:59
    expect(isNight(utc('2026-12-14T09:00:00Z'), w)).toBe(true);
  });

  it('a malformed window is the default window, never always day', () => {
    expect(validNightWindow({ day_start: '8am', day_end: '24:00', tz: 'Europe/Paris' })).toBe(false);
    expect(validNightWindow({ day_start: '08:00', day_end: '24:00', tz: 'Nowhere/Land' })).toBe(false);
    expect(validNightWindow({ day_start: '20:00', day_end: '08:00', tz: 'Europe/Paris' })).toBe(false);
    expect(validNightWindow(DEFAULT_NIGHT_WINDOW)).toBe(true);
    const bad = { day_start: 'x', day_end: 'y', tz: 'Europe/Paris' };
    expect(isNight(utc('2026-12-14T03:00:00Z'), bad)).toBe(true);
    expect(isNight(utc('2026-12-14T12:00:00Z'), bad)).toBe(false);
  });

  it('midnight local is minute 0, never 24:00', () => {
    expect(localMinutes(utc('2026-12-14T23:00:00Z'), 'Europe/Paris')).toBe(0);
    expect(localMinutes(utc('2026-12-14T22:59:00Z'), 'Europe/Paris')).toBe(23 * 60 + 59);
  });
});
