// KpopCards: wording of a date for the lobby and the history ("Today, 14:32", "Yesterday, 09:05", "4 November 2026, 18:10"). The dates show in the
// player's own time zone (the browser's, by default); the server keeps its Paris day for the rules.
import { localZone } from './local-time';

const fmt = (zone: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...o });

function parts(t: number, zone: string): { day: string; h: number; m: number } {
  const o: Record<string, string> = {};
  for (const p of fmt(zone, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t))) o[p.type] = p.value;
  return { day: `${o.year}-${o.month}-${o.day}`, h: Number(o.hour) % 24, m: Number(o.minute) };
}

/** The calendar day of an instant in a zone ('YYYY-MM-DD'): the player's, by default. */
export function dayIn(t: number, zone: string = localZone()): string {
  return parts(t, zone).day;
}

/** "Today, 14:32" / "Yesterday, 09:05" / "4 November 2026, 18:10", in the player's zone (pass a zone to pin one). */
export function whenLabel(t: number, now: number, zone: string = localZone()): string {
  const p = parts(t, zone);
  const day = p.day === dayIn(now, zone) ? 'Today' : p.day === dayIn(now - 86400000, zone) ? 'Yesterday' : fmt(zone, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(t));
  return `${day}, ${String(p.h).padStart(2, '0')}:${String(p.m).padStart(2, '0')}`;
}
