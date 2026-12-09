// KpopCards: the player's own clock, for display only. The server keeps its Paris day (the stack, the daily pack and the week turn at Paris midnight);
// the page tells the player WHEN that is for them, with Intl and the time zone of the browser. Nothing here runs on the server: the components
// ask for it after the mount (components/cards/use-local-time.ts), so the HTML the server sends and the first client render are the same.
import { PARIS_TZ } from './rules';

/** The IANA zone of the browser, or Europe/Paris when the browser does not say. */
export function localZone(): string {
  try {
    const z = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof z === 'string' && z !== '' ? z : PARIS_TZ;
  } catch {
    return PARIS_TZ;
  }
}

/** True for a zone name Intl accepts (a client's word is never trusted before this check). */
export function isIanaZone(z: unknown): z is string {
  if (typeof z !== 'string' || z.length < 1 || z.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(z)) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

/** "01:00": the 24-hour clock of an instant in a zone. */
export function clockIn(t: number, zone: string = localZone()): string {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t))) o[p.type] = p.value;
  return `${String(Number(o.hour) % 24).padStart(2, '0')}:${o.minute}`;
}

/** "Monday": the weekday name of an instant in a zone. */
export function weekdayIn(t: number, zone: string = localZone()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long' }).format(new Date(t));
}
