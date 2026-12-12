// Bunnyverse Cards, lot 4 and CARDS-WEEK1: when a reminder may leave. Pure. The hours are QUIET_HOURS of rules.ts (22:00 to 08:00) in the PLAYER'S own
// time zone (the IANA zone the browser sends with the push subscription; Europe/Paris when it is unknown): nothing is sent inside them, and a stack that
// filled during the night is told at 08:00 (the cron's next run after it). One reminder a day for a player (a day of the same zone).
import { isIanaZone } from './local-time';
import { PARIS_TZ, QUIET_HOURS } from './rules';

const fmts = new Map<string, Intl.DateTimeFormat>();

/** A zone the server will use: the stored one when Intl knows it, else Paris. */
export function zoneOrParis(zone: string | null | undefined): string {
  return isIanaZone(zone) ? zone : PARIS_TZ;
}

/** The hour (0 to 23) of an instant in a zone (Paris by default). */
export function hourIn(t: number | Date, zone: string | null | undefined = PARIS_TZ): number {
  const z = zoneOrParis(zone);
  let f = fmts.get(z);
  if (!f) { f = new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', hourCycle: 'h23' }); fmts.set(z, f); }
  return Number(f.format(new Date(t))) % 24;
}

/** The Paris hour of an instant, 0 to 23. */
export function parisHourOf(t: number | Date): number {
  return hourIn(t, PARIS_TZ);
}

/** The calendar day ('YYYY-MM-DD') of an instant in a zone. */
export function dayInZone(t: number | Date, zone: string | null | undefined = PARIS_TZ): string {
  return new Date(t).toLocaleDateString('en-CA', { timeZone: zoneOrParis(zone) });
}

/** True from 22:00 up to (not including) 08:00 in the player's zone (Paris when the zone is unknown). */
export function pushQuiet(t: number | Date, zone: string | null | undefined = PARIS_TZ): boolean {
  const h = hourIn(t, zone);
  return h >= QUIET_HOURS.from || h < QUIET_HOURS.to;
}

/** True when a reminder may leave now for a player last told on `lastSentDay` (a 'YYYY-MM-DD' of the player's zone, or null) and not told today
 *  (`today` is the day of `now` in that same zone). */
export function mayPush(now: number | Date, lastSentDay: string | null, today: string, zone: string | null | undefined = PARIS_TZ): boolean {
  return !pushQuiet(now, zone) && lastSentDay !== today;
}
