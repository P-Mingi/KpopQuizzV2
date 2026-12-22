// AUTOMOD-1 piece 5 (MOD2): "night" = outside the moderators' day window, 08:00 to 24:00 Europe/Paris by default. The window is a
// setting (`cm_automod_settings.night`, read by load.ts); the SQL twin is `cm_automod_is_night`. Pure: no clock, the caller passes the instant.
// Europe/Paris follows the daylight saving changes (UTC+1 in winter, UTC+2 in summer), so the window is read in wall-clock time of that zone.

export interface NightWindow {
  /** `HH:MM`, 00:00 to 23:59: from this minute the day window opens. */
  day_start: string;
  /** `HH:MM`, 00:00 to 24:00: from this minute the night starts (`24:00` = midnight). */
  day_end: string;
  /** An IANA time zone. */
  tz: string;
}

export const DEFAULT_NIGHT_WINDOW: NightWindow = { day_start: '08:00', day_end: '24:00', tz: 'Europe/Paris' };

const MINUTES = /^(\d{1,2}):(\d{2})$/;

/** Minutes since midnight of an `HH:MM` string (`24:00` allowed), or null when malformed. */
function minutesOf(hhmm: string): number | null {
  const m = MINUTES.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min !== 0)) return null;
  return h * 60 + min;
}

/** True when the value is a usable window (the loader keeps the default otherwise). */
export function validNightWindow(w: unknown): w is NightWindow {
  if (typeof w !== 'object' || w === null) return false;
  const x = w as Record<string, unknown>;
  if (typeof x.day_start !== 'string' || typeof x.day_end !== 'string' || typeof x.tz !== 'string') return false;
  const a = minutesOf(x.day_start);
  const b = minutesOf(x.day_end);
  if (a === null || b === null || a >= b) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: x.tz });
  } catch {
    return false;
  }
  return true;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formatters.set(tz, f);
  }
  return f;
}

/** Minutes since local midnight of an instant in a zone. */
export function localMinutes(at: Date | number | string, tz: string): number {
  const parts = formatter(tz).formatToParts(new Date(at));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return (h % 24) * 60 + m;
}

/** Outside the day window of the zone. A malformed window is read as the default one (never "always day"). */
export function isNight(at: Date | number | string, window: NightWindow = DEFAULT_NIGHT_WINDOW): boolean {
  const w = validNightWindow(window) ? window : DEFAULT_NIGHT_WINDOW;
  const now = localMinutes(at, w.tz);
  return now < minutesOf(w.day_start)! || now >= minutesOf(w.day_end)!;
}
